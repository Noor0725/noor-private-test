"""Offline contract for the standalone Business reader."""
import hashlib
import importlib.util
from io import BytesIO
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

spec = importlib.util.spec_from_file_location("materials", Path(__file__).parents[2] / "scripts/ppt-materials.py")
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
sha = lambda b: hashlib.sha256(b).hexdigest()
data = {"page": b"synthetic-preview", "type": b"# test", "source": b"example" * 35000}
pick = {"id": "sample", "version": "v1", "sha256": sha(b"manifest")}


def file(slot, mime, kind):
    return {"slot": slot, "kind": kind, "mime": mime, "path": "https://example.invalid/ignored",
            "sha256": sha(data[slot]), "size": len(data[slot])}


files = [file("page", "image/png", "body"), file("type", "text/markdown", "design"),
         file("source", next(k for k, v in app.TYPES.items() if v == ".pptx"), "deck")]
catalog = {"items": [{"pick": pick, "files": files[:2]}]}
queue = {"queue": [{"jobId": "j", "projectId": "example", "round": 2,
                   "pptAssets": [{"pick": pick, "files": files}]}]}


class Fake:
    broken = None
    calls = []

    def __init__(self, host, port, timeout):
        assert host == "business.ethansilas.com" and port == 443 and timeout > 0
        self.status = 200
        self.headers = {}

    def request(self, verb, url, headers):
        assert verb == "GET"
        pieces = urlsplit(url)
        path, args = pieces.path, parse_qs(pieces.query)
        assert not pieces.netloc and path.startswith("/api/noor/agent-upload/v1/")
        agent, ppt, kind = path.split("/")[-3:]
        assert ppt == "ppt" and headers["Authorization"] == "Bearer test-" + agent
        self.calls.append((agent, kind))
        if kind == "catalog":
            assert args["q"] == ["创业 路演"]
            self.headers["Content-Type"] = "application/json"
            self.data = BytesIO(json.dumps(catalog).encode())
            return
        assert kind == "file"
        for k, v in pick.items():
            assert args[k] == [v]
        if agent != app.BOT:
            assert args["round"] == ["2"] and args["projectId"] == ["example"]
        else:
            assert "round" not in args and "projectId" not in args
        obj = next(f for f in files if f["slot"] == args["slot"][0])
        self.headers = {"X-Content-SHA256": obj["sha256"], "Content-Type": obj["mime"]}
        raw = data[obj["slot"]]
        if self.broken == "digest":
            raw = b"!" * len(raw)
        if self.broken == "short":
            raw = raw[:-1]
        if self.broken == "mime":
            self.headers["Content-Type"] = "text/html"
        if self.broken == "redirect":
            self.status = 302
        if self.broken == "auth":
            self.status = 403
        self.data = BytesIO(raw)

    def getresponse(self):
        return self

    def getheader(self, name, default=None):
        return self.headers.get(name, default)

    def read(self, n):
        return self.data.read(n)

    def close(self):
        pass


class TestReader(unittest.TestCase):
    def setUp(self):
        Fake.calls.clear()
        env = {"NOOR_UPLOAD_TOKEN_" + a.replace("-", "_").upper(): "test-" + a
               for a in (app.BOT, "codex", "antigravity")}
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for p in (patch.dict(os.environ, env, clear=True), patch.object(app, "HTTPSConnection", Fake)):
            p.start()
            self.addCleanup(p.stop)
        self.base = Path(temp.name)
        self.source, self.out = self.base / "input.json", self.base / "out"
        self.source.write_text(json.dumps(catalog))
        self.preview = ["preview", str(self.source), "sample@v1", "--out", str(self.out)]
        self.sel = self.out / "sample@v1"

    def test_browse_preview_and_select(self):
        self.assertEqual(app.run(["catalog", "创业 路演"]), catalog)
        self.assertEqual(app.run(self.preview), {"checked": [pick]})
        self.assertEqual((self.sel / "page.png").read_bytes(), data["page"])
        self.assertEqual((self.sel / "type.md").read_bytes(), data["type"])
        self.assertFalse((self.sel / "source.pptx").exists())
        self.assertEqual(app.run(["select", str(self.sel)]), {"pptAssets": [pick]})
        self.assertEqual(len(Fake.calls), 3)
        with self.assertRaises(ValueError):
            app.run(["select", str(self.sel), str(self.sel)])
        (self.sel / "page.png").chmod(0o600)
        (self.sel / "page.png").write_bytes(b"bad")
        with self.assertRaises(ValueError):
            app.run(["select", str(self.sel)])
        with self.assertRaises(ValueError):
            app.run(self.preview)
        self.assertEqual((self.sel / "page.png").read_bytes(), b"bad")

    def test_no_partial_output(self):
        for failure in ("digest", "mime", "short", "redirect", "auth"):
            with patch.object(Fake, "broken", failure), self.assertRaises(ValueError):
                app.run(self.preview)
            self.assertEqual(list(self.base.iterdir()), [self.source])

    def test_rejects_deck_and_invalid_names_before_read(self):
        for obj in ({"pick": pick, "files": files},
                    {"pick": pick, "files": [{**files[0], "slot": "../../bad"}, files[1]]}):
            self.source.write_text(json.dumps({"items": [obj]}))
            with self.assertRaises(ValueError):
                app.run(self.preview)
        self.assertEqual(Fake.calls, [])

    def test_current_round_only(self):
        self.source.write_text(json.dumps(queue))
        req = ["fetch", str(self.source), "--round", "2", "--project-id", "example"]
        with self.assertRaises(ValueError):
            app.run(req + ["--agent", "codex", "--round", "1", "--out", str(self.out)])
        self.assertEqual(Fake.calls, [])
        for who in ("codex", "antigravity"):
            target = self.base / who
            app.run(req + ["--agent", who, "--out", str(target)])
            self.assertEqual((target / "sample@v1/source.pptx").read_bytes(), data["source"])


if __name__ == "__main__":
    unittest.main()
