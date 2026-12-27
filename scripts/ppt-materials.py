#!/usr/bin/env python3
"""Read Business PPT assets. No writes to NOOR and no third-party hosts."""
import argparse
import hashlib
from http.client import HTTPSConnection, HTTPException
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import urlencode

HOST = "business.ethansilas.com"
API = "/api/noor/agent-upload/v1/"
BOT = "grok-bot"
KEY = re.compile(r"[a-z0-9][a-z0-9._-]{0,79}")
HEX = re.compile(r"[0-9a-f]{64}")
TYPES = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp",
         "text/markdown": ".md",
         "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read_json(path):
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def request(agent, action, query, sink=None, spec=None):
    require(agent in (BOT, "codex", "antigravity") and action in ("catalog", "file"), "无效的只读请求")
    token = os.environ.get("NOOR_UPLOAD_TOKEN_" + agent.replace("-", "_").upper(), "")
    require(bool(token), "请在已配置对应身份的执行环境运行")
    conn = HTTPSConnection(HOST, 443, timeout=30)
    try:
        # Construct the URL here. Never follow redirects or a local manifest URL.
        conn.request("GET", API + agent + "/ppt/" + action + "?" + urlencode(query),
                     headers={"Authorization": "Bearer " + token, "Accept-Encoding": "identity"})
        resp = conn.getresponse()
        require(resp.status == 200, "只读请求未通过，HTTP " + str(resp.status))
        mime = resp.getheader("Content-Type", "").split(";")[0].strip()
        if spec is None:
            require(mime == "application/json", "未返回目录")
            data = resp.read(4_194_305)
            require(len(data) <= 4_194_304, "目录过大")
            return json.loads(data)
        require(mime == spec["mime"] and resp.getheader("X-Content-SHA256") == spec["sha256"],
                "服务端对象类型或摘要变化")
        count, digest = 0, hashlib.sha256()
        while True:
            part = resp.read(131072)
            if not part:
                break
            count += len(part)
            require(count <= spec["size"], "对象超过声明长度")
            digest.update(part)
            sink.write(part)
        require(count == spec["size"] and digest.hexdigest() == spec["sha256"], "文件校验失败")
    finally:
        conn.close()


def validate(item, allow_deck):
    pick = item["pick"]
    require(set(pick) == {"id", "version", "sha256"} and
            KEY.fullmatch(pick["id"]) and KEY.fullmatch(pick["version"]) and
            HEX.fullmatch(pick["sha256"]), "选材版本无效")
    kinds = []
    slots = set()
    files = item["files"]
    require(isinstance(files, list) and 2 <= len(files) <= 24, "素材清单不完整")
    for f in files:
        slot, kind, mime = f["slot"], f["kind"], f["mime"]
        require(KEY.fullmatch(slot) and slot not in slots and HEX.fullmatch(f["sha256"]) and
                type(f["size"]) is int and f["size"] > 0 and mime in TYPES, "素材对象无效")
        require(kind in ("body", "cover", "design", "deck") and
                ((kind == "design" and mime == "text/markdown") or
                 (kind in ("body", "cover") and mime.startswith("image/")) or
                 (allow_deck and kind == "deck" and TYPES[mime] == ".pptx")), "素材不在读取范围")
        slots.add(slot)
        kinds.append(kind)
    require("body" in kinds and kinds.count("design") == 1 and kinds.count("deck") <= 1,
            "正文预览或风格卡缺失")
    return pick


def filename(f):
    return f["slot"] + TYPES[f["mime"]]


def download(where, agent, items, scope):
    require(1 <= len(items) <= 12 and not where.exists(), "请选择 1 至 12 个版本并使用新目录")
    where.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".noor-ppt-", dir=where.parent) as t:
        root = Path(t) / "checked"
        root.mkdir(mode=0o700)
        for item in items:
            pick = validate(item, bool(scope))
            sub = root / (pick["id"] + "@" + pick["version"])
            sub.mkdir(mode=0o700)
            for f in item["files"]:
                target = sub / filename(f)
                with target.open("xb") as sink:
                    request(agent, "file", {**pick, "slot": f["slot"], **scope}, sink, f)
                target.chmod(0o400)
            with (sub / "manifest.json").open("x", encoding="utf-8") as h:
                json.dump({"pick": pick, "files": item["files"]}, h, ensure_ascii=False, indent=2)
        require(not where.exists(), "目标目录已存在")
        root.rename(where)
    return {"checked": [item["pick"] for item in items]}


def reviewed(paths):
    require(1 <= len(paths) <= 12, "请选择 1 至 12 个已看过的版本目录")
    picks = []
    for base in paths:
        item = read_json(base / "manifest.json")
        pick = validate(item, False)
        require(all(p["id"] != pick["id"] for p in picks), "同一素材只选一个版本")
        for f in item["files"]:
            path = base / filename(f)
            require(not path.is_symlink() and path.is_file() and path.stat().st_size == f["size"],
                    "本地预览或风格卡不完整")
            digest = hashlib.sha256()
            with path.open("rb") as handle:
                for chunk in iter(lambda: handle.read(131072), b""):
                    digest.update(chunk)
            require(digest.hexdigest() == f["sha256"], "预览或风格卡被改动，请重新核对")
        picks.append(pick)
    return {"pptAssets": picks}


def run(args):
    ap = argparse.ArgumentParser(description="Business PPT 素材只读工具")
    sub = ap.add_subparsers(dest="action", required=True)
    catalog = sub.add_parser("catalog")
    catalog.add_argument("q", nargs="?", default="")
    catalog.add_argument("--topic", default="")
    catalog.add_argument("--page", type=int, default=1)
    preview = sub.add_parser("preview")
    preview.add_argument("catalog", type=Path)
    preview.add_argument("choices", nargs="+", metavar="ID@VERSION")
    preview.add_argument("--out", type=Path, required=True)
    select = sub.add_parser("select")
    select.add_argument("reviewed", nargs="+", type=Path, metavar="预览版本目录")
    fetch = sub.add_parser("fetch")
    fetch.add_argument("queue", type=Path)
    fetch.add_argument("--project-id", required=True)
    fetch.add_argument("--round", type=int, required=True)
    fetch.add_argument("--agent", choices=("codex", "antigravity"), required=True)
    fetch.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(args)
    if a.action == "catalog":
        return request(BOT, "catalog", {"q": a.q, "topic": a.topic, "page": a.page})
    if a.action == "select":
        return reviewed(a.reviewed)
    if a.action == "preview":
        items = read_json(a.catalog)["items"]
        targets = [i for i in items if (i["pick"]["id"] + "@" + i["pick"]["version"]) in a.choices]
        require(len(targets) == len(a.choices), "请指定目录中确实存在的 ID@VERSION")
        return download(a.out, BOT, targets, {})
    data = read_json(a.queue)
    jobs = data.get("queue", [data])
    matches = [x for x in jobs if x.get("projectId") == a.project_id and x.get("round") == a.round
               and x.get("jobId") and x.get("pptAssets") and not x.get("blocked")]
    require(len(matches) == 1 and a.round > 0, "请使用本身份、本项目和当前轮次的任务回执")
    return download(a.out, a.agent, matches[0]["pptAssets"], {"projectId": a.project_id, "round": a.round})


if __name__ == "__main__":
    os.umask(0o077)
    try:
        print(json.dumps(run(sys.argv[1:]), ensure_ascii=False, indent=2))
    except (ValueError, TypeError, KeyError, AttributeError, OSError, HTTPException) as exc:
        message = str(exc) if type(exc) is ValueError else type(exc).__name__
        print("素材读取未完成 · " + message, file=sys.stderr)
        sys.exit(1)
