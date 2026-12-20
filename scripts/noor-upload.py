#!/usr/bin/env python3
"""NOOR 智能体上传客户端。"""
import argparse
import base64
import hashlib
import json
import mimetypes
import os
from pathlib import Path
import re
import sys
import shutil
import uuid
import urllib.parse
import subprocess
import time
import urllib.error
import urllib.request

USER_AGENT = "NOOR-Workspace-Upload/1.0 (+https://business.ethansilas.com/)"
BASE = "https://business.ethansilas.com/api/noor/agent-upload/v1"
AGENTS = {
    "antigravity": "NOOR_UPLOAD_TOKEN_ANTIGRAVITY",
    "codex": "NOOR_UPLOAD_TOKEN_CODEX",
    "grok-bot": "NOOR_UPLOAD_TOKEN_GROK_BOT",
}
TARGETS = ("handoff", "artifact", "library")
CODES = ("upload_failed", "task_failed", "source_unavailable", "validation_failed", "transfer_failed")
TEXT_LIMIT = 30_000
FILE_LIMIT = 10 * 1024 * 1024


class ClientError(Exception):
    pass


class NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def parse_args(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    parser = argparse.ArgumentParser(
        description="NOOR · business 派单与轮次交付",
        epilog="python scripts/noor-upload.py --project-id ID --round 1 --role main|preview --file PATH",
        allow_abbrev=False)
    index = 2 if argv[:1] == ["--config"] else int(bool(argv and argv[0].startswith("--config=")))
    if argv[index:] and argv[index].startswith("--") and any(arg.split("=")[0] == "--role" for arg in argv[index:]):
        argv.insert(index, "deliver")
    parser.add_argument("--config", type=Path, default=Path(__file__).resolve().with_name("agent.env"),
                        help="智能体配置文件（默认脚本同目录的 agent.env）")
    commands = parser.add_subparsers(dest="command", required=True)
    for command_name in ("finish", "run"):
        command = commands.add_parser(command_name, help="按完成清单提交" if command_name == "finish" else "验收命令成功后提交")
        command.add_argument("--manifest", type=Path, required=True)
        if command_name == "run":
            command.add_argument("argv", nargs=argparse.REMAINDER, metavar="-- 验收命令及参数")
    templates = commands.add_parser("templates", help="列出接单模板，或生成单份待填写的新单 JSON")
    templates.add_argument("--id")
    templates.add_argument("--channel", choices=("direct", "qwj", "other"), default="direct")
    rounds = commands.add_parser("rounds", help="读取本智能体的待处理轮次")
    take = commands.add_parser("take", help="business 领取指定轮次并按已选分工派单")
    deliver = commands.add_parser("deliver", help="交付本轮文件")
    for command in (rounds, take, deliver):
        command.add_argument("--project-id", dest="project", required=command != rounds)
        command.add_argument("--round", type=int, required=command != rounds)
        command.add_argument("--host", choices=("grok", "mac"),
                             default="mac" if sys.platform == "darwin" and command != rounds else "grok")
    for command in (take, deliver):
        command.add_argument("--dry-run", action="store_true")
    deliver.add_argument("--file", type=Path, required=True)
    deliver.add_argument("--role", choices=("main", "preview"), required=True)
    deliver.add_argument("--job", help="可选的派单任务 ID")
    deliver.set_defaults(target="artifact", publish=True, project_name=None, summary="", mime=None, key=None)
    dispatch = commands.add_parser("dispatch", help="Grok Bot 立项或分配轮次")
    dispatch.add_argument("--json-file", type=Path, required=True)
    upload = commands.add_parser("upload", aliases=["publish"], help="上传文字或单个文件；publish 送入共享工作区")
    failure = commands.add_parser("failure", help="上报一次失败")
    for command in (upload, failure):
        command.add_argument("target", choices=TARGETS, help="上传去向")
        command.add_argument("--key", help="自定义幂等键，8–128 位字母数字或 ._:-")
    upload.add_argument("--title", required=True)
    upload.add_argument("--summary", default="")
    upload.add_argument("--round", type=int, help="派单回执中的轮次")
    upload.add_argument("--project", help="项目 ID，artifact 必填")
    upload.add_argument("--publish", action="store_true", help="将本次提交发布到共享工作区")
    upload.add_argument("--project-name", help="首次同步项目时使用的实际名称，配合 --project")
    upload.add_argument("--job", help="向已登记的文字任务交结果，或续交被退回的版本")
    content = upload.add_mutually_exclusive_group(required=True)
    content.add_argument("--text", help="文字正文")
    content.add_argument("--text-file", type=Path, help="读取指定 UTF-8 文件作为文字正文")
    content.add_argument("--file", type=Path, help="上传指定附件")
    upload.add_argument("--mime", help="附件 MIME 类型，默认由文件名推断")
    failure.add_argument("--title", default="")
    failure.add_argument("--code", default="upload_failed", choices=CODES)
    args = parser.parse_args(argv)
    if args.command in ("rounds", "take", "deliver"):
        if args.project is not None:
            identifier(args.project, "项目 ID")
        if args.round is not None and not 1 <= args.round <= 500:
            raise ClientError("轮次应为 1–500")
    if args.command == "deliver":
        args.title = string(args.file.name, "文件名", 160)
        if args.job:
            identifier(args.job, "任务 ID")
        if args.role == "preview" and args.file.suffix.lower() not in (".pdf", ".jpg", ".jpeg", ".png", ".webp", ".mp4"):
            raise ClientError("预览件需为 PDF、PNG、JPG、WebP 或 MP4")
    args.explicit_config = bool(index)
    if not index:
        agent = "grok-bot" if args.command in ("take", "dispatch") else os.environ.get("NOOR_AGENT")
        if agent in AGENTS:
            named = Path.home() / ".config" / "noor" / (agent + ".env")
            if not args.config.exists() or (args.command in ("rounds", "take", "deliver", "dispatch") and named.is_file()):
                args.config = named
    return args


def credentials(path, *, prefer_file=False, dry_run=False):
    values = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip() and not line.lstrip().startswith("#"):
                name, separator, value = line.partition("=")
                if not separator or name.strip() not in {"NOOR_AGENT", *AGENTS.values()}:
                    raise ClientError("配置文件格式无效")
                values[name.strip()] = value.strip()
    configured = values.get("NOOR_AGENT")
    if not configured and path.stem in AGENTS and AGENTS[path.stem] in values:
        configured = path.stem
    agent = (configured if prefer_file else None) or os.environ.get("NOOR_AGENT") or configured
    if agent not in AGENTS:
        raise ClientError("请配置 NOOR_AGENT 和该智能体的上传 Token")
    if dry_run:
        return agent, None
    token = os.environ.get(AGENTS[agent]) or values.get(AGENTS[agent])
    if not token or not re.fullmatch(r"[!-~]{1,512}", token):
        raise ClientError("请配置 " + AGENTS[agent])
    return agent, token


def read_file(path, limit):
    if not path.is_file():
        raise ClientError("指定路径应为普通文件")
    with path.open("rb") as handle:
        data = handle.read(limit + 1)
    if not data or len(data) > limit:
        raise ClientError("文件须有内容，最多 " + str(limit) + " 字节")
    return data


def build_request(args, agent):
    target = args.target
    title = args.title.strip()
    if len(title) > 160 or (args.command != "failure" and not title):
        raise ClientError("请使用 1–160 字的标题")
    if args.command == "failure":
        route = "status"
        body = {"status": "failed", "target": target, "code": args.code}
        if title:
            body["title"] = title
    else:
        route = target
        body = {"title": title}
        project = (args.project or "").strip()
        if target == "artifact" and not project:
            raise ClientError("项目产物需要 --project 项目ID")
        if project:
            body["projectId"] = project
        publish = args.command == "publish" or args.publish
        if args.job:
            if not publish or target == "library":
                raise ClientError("--job 用于 publish handoff 或 publish artifact")
            body["jobId"] = args.job.strip()
        if getattr(args,"round",None) is not None:
            if args.command == "deliver":
                if agent not in ("antigravity", "codex"):
                    raise ClientError("请使用领取此任务的 Codex 或 Antigravity 身份")
                if args.file.resolve() == args.config.resolve() or args.file.suffix.lower() == ".env":
                    raise ClientError("请核对交付文件")
                body.update(role=args.role, host=args.host)
            if not (publish and target == "artifact" and (args.job or args.command == "deliver") and args.round > 0):
                raise ClientError("--round 须配合 publish artifact、--project 和 --job")
            body["round"] = args.round
        if args.project_name and not (project and publish):
            raise ClientError("--project-name 需要项目 ID，并使用 publish")
        if publish:
            body["visibility"] = "workspace"
        if args.project_name:
            body["projectName"] = args.project_name.strip()
        if args.summary:
            body["summary"] = args.summary.strip()
        if args.file:
            if target == "handoff":
                raise ClientError("文字交接需要 --text 或 --text-file")
            download_only = getattr(args, "round", None) and args.file.suffix.lower() in {".step", ".stp", ".zip"}
            raw = read_file(args.file, 5 * 1024 * 1024 if publish and not download_only else FILE_LIMIT)
            if args.command == "deliver" and args.file.suffix.lower() == ".pdf":
                if re.search(rb"/Encrypt\b", raw):
                    raise ClientError("NOOR 不收加密 PDF，请从源件另导出普通 PDF，保留本单要求的水印")
                if re.search(rb"/(?:JavaScript|JS|OpenAction|AA|Launch|URI|EmbeddedFile|RichMedia|XFA|AcroForm|ObjStm)\b", raw):
                    raise ClientError("请从源件另导出不含交互、外链、附件和对象流的普通 PDF")
            formats = {".md": "text/markdown", ".dxf": "application/dxf", ".tex": "application/x-tex"}
            mime = args.mime or formats.get(args.file.suffix.lower()) or mimetypes.guess_type(args.file.name)[0] or "application/octet-stream"
            body["file"] = {"name": args.file.name, "mime": mime,
                            "base64": base64.b64encode(raw).decode("ascii"),
                            "sha256": hashlib.sha256(raw).hexdigest()}
        else:
            if args.mime:
                raise ClientError("--mime 配合 --file 使用")
            text = args.text if args.text is not None else read_file(args.text_file, TEXT_LIMIT).decode("utf-8")
            if not text.strip() or len(text.encode("utf-8")) > TEXT_LIMIT:
                raise ClientError("文字须有内容，最多 30000 UTF-8 字节")
            body["content"] = text
    if args.key:
        if not re.fullmatch(r"[A-Za-z0-9._:-]{8,128}", args.key):
            raise ClientError("幂等键格式无效")
        body["idempotencyKey"] = args.key
    else:
        canonical = json.dumps([agent, route, body], sort_keys=True, ensure_ascii=False,
                               separators=(",", ":")).encode("utf-8")
        body["idempotencyKey"] = "cli-" + hashlib.sha256(canonical).hexdigest()
    return route, body


def submit(agent, token, route, body, opener=None, sleep=time.sleep):
    if opener is None:
        opener = urllib.request.build_opener(NoRedirects())
    payload = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    request = urllib.request.Request(BASE + "/" + agent + "/" + route, method="POST", data=payload, headers={
        "User-Agent": USER_AGENT, "Authorization": "Bearer " + token, "Content-Type": "application/json", "Accept": "application/json",
    })
    for attempt in range(3):
        try:
            with opener.open(request, timeout=40) as response:
                result = json.loads(response.read(32769))
                if not isinstance(result, dict) or result.get("ok") is not True:
                    raise ClientError("服务返回了无法识别的响应")
                receipt = result.get("activity" if route == "status" else "upload") or {}
                output = {"status": response.status, "id": receipt.get("id"), "agent": agent,
                          "duplicate": bool(result.get("duplicate")), "idempotencyKey": body["idempotencyKey"]}
                if isinstance(receipt.get("workspace"), dict):
                    output["workspace"] = receipt["workspace"]
                if body.get("role"):
                    verify_delivery(agent, body, receipt, response.status)
                    output["sha256"] = receipt["sha256"]
                return output
        except urllib.error.HTTPError as error:
            with error:
                try:
                    detail = json.loads(error.read(2048)).get("error", {}).get("code", "")
                except (ValueError, AttributeError):
                    detail = ""
            if not isinstance(detail, str) or not re.fullmatch(r"[a-z_]{1,50}", detail):
                detail = ""
            retryable = error.code in (408, 429, 500, 502, 503, 504) or (error.code == 409 and detail == "workspace_busy")
            if attempt == 2 or not retryable:
                raise ClientError("HTTP " + str(error.code) + (" " + detail if detail else "")) from None
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise ClientError("连接失败，可使用原命令重试") from None
        sleep(2 ** attempt)
    raise ClientError("请求失败")


def verify_delivery(agent, body, receipt, status):
    target = receipt.get("workspace") or {}
    required = ["jobId", "attachmentId", "materialId", "materialVersionId"]
    if body["role"] == "main":
        required.extend(["fileId", "versionId", "approvalId"])
    if (status not in (200, 201) or not isinstance(target, dict) or not receipt.get("id")
            or receipt.get("agent") != agent or receipt.get("kind") != "file"
            or receipt.get("target") != "artifact" or receipt.get("projectId") != body["projectId"]
            or receipt.get("sha256") != body["file"]["sha256"]
            or not all(target.get(key) for key in required)
            or any(target.get(key) != body[key] for key in ("projectId", "round", "role", "host"))
            or ("jobId" in body and target["jobId"] != body["jobId"])):
        raise ClientError("回执与交付文件、项目或轮次不符，请用原命令核对")
    identifier(receipt["id"], "上传回执", r"upl_[a-z0-9-]{1,64}")


def fields(value, allowed, required, label):
    if not isinstance(value, dict) or not required.issubset(value) or not set(value).issubset(allowed):
        raise ClientError(label + "字段无效")
    return value


def identifier(value, label, pattern=r"[A-Za-z0-9_-]{1,128}"):
    if not isinstance(value, str) or not re.fullmatch(pattern, value):
        raise ClientError(label + "格式无效")
    return value


def string(value, label, limit):
    if not isinstance(value, str) or not value.strip() or len(value.strip().encode("utf-16-le")) // 2 > limit:
        raise ClientError(label + "无效或超过字数限制")
    return value.strip()


def item_payload(spec, slot, target, manifest, base, config, agent):
    allowed = {"title", "summary", "textFile", "text", "file", "mime", "jobId"}
    if target == "artifact":
        allowed.add("id")
    fields(spec, allowed, {"title"}, slot)
    sources = [key for key in ("text", "textFile", "file") if key in spec]
    if len(sources) != 1 or (target == "handoff" and sources[0] == "file"):
        raise ClientError(slot + " 须指定唯一交付内容")
    key = sources[0]
    if not isinstance(spec[key], str) or not spec[key].strip():
        raise ClientError(slot + " 的内容或路径为空")
    if "mime" in spec and (key != "file" or not isinstance(spec["mime"], str) or
                            not re.fullmatch(r"[\w.+-]+/[\w.+-]+", spec["mime"])):
        raise ClientError(slot + " 的 MIME 类型无效")
    path = None if key == "text" else base / spec[key]
    if path is not None and path.resolve() == config.resolve():
        raise ClientError("所选交付件是客户端配置")
    job = spec.get("jobId")
    if job is not None:
        identifier(job, "jobId")
    identity = json.dumps([agent, manifest["eventId"], target, slot], separators=(",", ":")).encode()
    args = argparse.Namespace(command="publish", target=target, title=string(spec["title"], "标题", 160),
                              summary=string(spec["summary"], "摘要", 1000) if spec.get("summary") != "" and "summary" in spec else "",
                              project=manifest["projectId"], project_name=manifest.get("projectName"), job=job,
                              text=spec["text"] if key=="text" else None, text_file=path if key=="textFile" else None,
                              file=path if key=="file" else None, mime=spec.get("mime"),
                              key="finish-"+hashlib.sha256(identity).hexdigest(), publish=True)
    _, body = build_request(args, agent)
    return body


def prepare_finish(path, config, agent):
    manifest = json.loads(read_file(path, 1024 * 1024).decode("utf-8"))
    fields(manifest, {"eventId", "agent", "visibility", "projectId", "projectName", "jobId", "instruction", "result", "artifacts"},
           {"eventId", "visibility", "projectId", "result"}, "完成清单")
    identifier(manifest["eventId"], "eventId", r"[A-Za-z0-9._:-]{1,128}")
    identifier(manifest["projectId"], "projectId")
    if manifest["projectId"] in ("noor_connect_text", "noor_connect_synthetic"):
        raise ClientError("请选择业务项目")
    if manifest["visibility"] != "workspace" or ("agent" in manifest and manifest["agent"] != agent):
        raise ClientError("请核对共享工作区与智能体身份")
    if "projectName" in manifest:
        manifest["projectName"] = string(manifest["projectName"], "项目名", 160)
    result = fields(manifest["result"], {"title", "summary", "textFile", "text"}, {"title"}, "文字结果")
    if "jobId" in manifest:
        identifier(manifest["jobId"], "jobId")
        result = dict(result, jobId=manifest["jobId"])
    handoff = item_payload(result, "result", "handoff", manifest, path.parent, config, agent)
    if "instruction" in manifest:
        if "jobId" in manifest:
            raise ClientError("已有任务保留原指令，请仅传 jobId")
        spec = fields(manifest["instruction"], {"title", "text", "textFile"}, {"title"}, "项目指令")
        data = item_payload(spec, "instruction", "handoff", manifest, path.parent, config, agent)
        handoff["instruction"] = {"title": data["title"], "content": data["content"]}
    artifacts = manifest.get("artifacts", [])
    if not isinstance(artifacts, list):
        raise ClientError("artifacts 须为数组")
    attachments = {}
    for item in artifacts:
        if not isinstance(item,dict):
            raise ClientError("项目产物字段无效")
        slot = identifier(item.get("id"), "产物 id")
        if slot in attachments:
            raise ClientError("同一完成事件内产物 id 必须唯一")
        attachments[slot] = item_payload(item, slot, "artifact", manifest, path.parent, config, agent)
    # The handoff is the first durable receipt. Binding the complete file set to it
    # rejects an altered retry before it can append a different artifact to a prior run.
    digest = hashlib.sha256()
    for slot, body in [("result", handoff), *sorted(attachments.items())]:
        digest.update(json.dumps([slot, body], ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8"))
        digest.update(b"\n")
    handoff["completionDigest"] = digest.hexdigest()
    return manifest, handoff, attachments


def progress(label, receipt=None):
    if receipt is not None:
        upload_id = receipt.get("id")
        if not isinstance(upload_id, str) or not re.fullmatch(r"upl_[a-z0-9-]{1,64}", upload_id):
            raise ClientError("上传回执标识无效")
        state = "已保存" if not receipt.get("duplicate") else "已存在，沿用原回执"
        label += f' · HTTP {receipt["status"]} · {state} · {upload_id}'
    print(label, file=sys.stderr, flush=True)


def finish(path, config, agent, token, send=None):
    send = send or submit
    manifest, handoff, attachments = prepare_finish(path, config, agent)
    progress("正在提交文字结果")
    receipt = send(agent, token, "handoff", handoff)
    workspace = receipt.get("workspace") or {}
    if (workspace.get("completionDigest") != handoff["completionDigest"] or
            not all(workspace.get(field) for field in ("jobId","fileId","versionId","approvalId")) or
            workspace.get("projectId") != manifest["projectId"]):
        raise ClientError("交接回执与完成事件不一致，请核对后用同一清单重试")
    progress("文字结果", receipt)
    outputs = []
    for slot, body in attachments.items():
        try:
            progress("正在提交产物 " + slot)
            item = send(agent, token, "artifact", body)
            target = item.get("workspace") or {}
            if (target.get("projectId") != manifest["projectId"] or
                    not all(target.get(field) for field in ("jobId","fileId","versionId","approvalId"))):
                raise ClientError("项目产物回执无效")
        except ClientError as error:
            raise ClientError(f"产物 {slot} 未完成（已收到 {len(outputs)} 份产物回执）。{error}") from None
        progress("产物 " + slot, item)
        outputs.append({"id":slot,"upload":item})
    return {"eventId":manifest["eventId"], "agent":agent, "projectId":manifest["projectId"],
            "handoff":receipt, "artifacts":outputs}


def round_request(agent, token, args, dispatch=None):
    route = "dispatch" if dispatch is not None else "rounds" if args.command == "take" else args.command
    if route == "dispatch" and agent != "grok-bot":
        raise ClientError("派单使用 Grok Bot 的配置")
    headers = {"User-Agent": USER_AGENT, "Authorization": "Bearer " + token, "Accept": "application/json"}
    data = None
    if route == "dispatch":
        data = read_file(args.json_file, 24000) if dispatch is None else json.dumps(dispatch, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    else:
        query = {"projectId": args.project, "round": args.round, "host": args.host}
        route += "?" + urllib.parse.urlencode({k: v for k, v in query.items() if v is not None})
    request = urllib.request.Request(BASE + "/" + agent + "/" + route, data=data, headers=headers)
    try:
        with urllib.request.build_opener(NoRedirects()).open(request, timeout=40) as response:
            result = json.loads(response.read(8 * 1024 * 1024))
            if not isinstance(result, dict):
                raise ClientError("轮次响应无效")
            if route == "dispatch":
                payload = json.loads(data)
                checked = result.get("assignments")
                if (not result.get("ok") or not result.get("projectId") or result.get("round") != payload.get("round", 1)
                        or payload.get("projectId", result["projectId"]) != result["projectId"]
                        or not isinstance(checked, list) or not checked
                        or not all(item.get("jobId") for item in checked)
                        or [item.get("agent") for item in checked] != [item.get("agent") for item in payload["assignments"]]):
                    raise ClientError("派单回执与本轮分工不符")
            elif not isinstance(result.get("queue"), list):
                raise ClientError("轮次队列无效")
            return result
    except urllib.error.HTTPError as error:
        with error:
            result = json.loads(error.read(16384))
        raise ClientError(f"HTTP {error.code} {result.get('error', '')}") from None


def template_request(args):
    url = BASE.partition("/api/noor/")[0] + "/scripts/noor-templates.json"
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.build_opener(NoRedirects()).open(request, timeout=30) as response:
        catalog = json.loads(response.read(512 * 1024))
    if not isinstance(catalog, dict) or catalog.get("schema") != 1 or not isinstance(catalog.get("templates"), list):
        raise ClientError("模板目录无效")
    templates = catalog["templates"]
    if not args.id:
        return [{"id": item["id"], "name": item["name"], "category": item["label"], "intake": item["intake"]}
                for item in templates]
    item = next((t for t in templates if t["id"] == args.id), None)
    if item is None:
        raise ClientError("模板不存在，请使用 templates 核对模板 ID")
    payload = item["qwj" if args.channel == "qwj" else "direct"]
    if payload["order"]["templateId"] != args.id or payload["plan"]["host"] != "grok":
        raise ClientError("接单格式与模板不符")
    payload["order"]["channel"] = args.channel
    payload["operationId"] = str(uuid.uuid4())
    return payload


def take_round(agent, token, args):
    if agent != "grok-bot":
        raise ClientError("请使用 business 中枢的 grok-bot 配置")
    queue = round_request(agent, token, args)["queue"]
    matches = [row for row in queue if row.get("projectId") == args.project and row.get("round") == args.round]
    if len(matches) != 1:
        raise ClientError("指定轮次不在这台设备的待派队列，请核对轮次、设备或既有派单回执")
    row = matches[0]
    plan = row.get("plan") or {}
    tasks = row.get("suggestedAssignments") or []
    if plan.get("host") != args.host or not tasks or row.get("coordinator") != "business":
        raise ClientError("请核对本轮执行设备和分工")
    binaries = {"antigravity": "agy", "codex": "codex"}
    if any(t.get("agent") not in binaries for t in tasks):
        raise ClientError("未知的执行人")
    available = [t for t in tasks if shutil.which(binaries[t["agent"]])]
    if plan.get("mode") == "auto" and available:
        tasks = available[:1]
    elif len(available) != len(tasks):
        raise ClientError("本机找不到所需 CLI，尚未派单")
    key = f"noor:business:{args.project}:{args.round}:{args.host}"
    payload = {"projectId": args.project, "round": args.round, "host": args.host,
               "operationId": str(uuid.uuid5(uuid.NAMESPACE_URL, key)), "assignments": tasks}
    if args.dry_run:
        return {"dryRun": True, "dispatch": payload}
    return round_request(agent, token, args, payload)


def main(argv=None):
    try:
        args = parse_args(argv)
        if args.command == "templates":
            print(json.dumps(template_request(args), ensure_ascii=False, indent=2))
            return 0
        if args.command == "run":
            if len(args.argv) < 2 or args.argv[0] != "--":
                raise ClientError("请用 -- 指定验收程序和参数")
            progress("开始验收")
            try:
                code = subprocess.run(args.argv[1:], stdout=sys.stderr, check=False).returncode
            except FileNotFoundError:
                print("找不到验收程序", file=sys.stderr)
                return 127
            if code:
                progress("验收未通过")
                return code if code > 0 else 128-code
            progress("验收通过")
        agent, token = credentials(args.config, prefer_file=args.explicit_config,
                                   dry_run=args.command == "deliver" and args.dry_run)
        if args.command == "take":
            result = take_round(agent, token, args)
        elif args.command in ("finish", "run"):
            result = finish(args.manifest, args.config, agent, token)
        elif args.command in ("rounds", "dispatch"):
            result = round_request(agent, token, args)
        else:
            route, body = build_request(args, agent)
            if args.command == "deliver" and args.dry_run:
                body["file"].pop("base64")
                result = {"dryRun": True, "agent": agent, "upload": body}
            else:
                result = submit(agent, token, route, body)
        print(json.dumps(result, ensure_ascii=False))
    except (OSError, UnicodeError, ValueError, ClientError, KeyError, TypeError, AttributeError) as error:
        print(str(error) if isinstance(error, ClientError) else "读取配置、输入或服务响应失败", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
