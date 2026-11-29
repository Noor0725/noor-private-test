import contextlib
import json
import os
from pathlib import Path
import importlib.util
from io import StringIO
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
CLI = Path(__file__).resolve().parents[2] / "scripts" / "noor-upload.py"
module = importlib.util.spec_from_file_location("noor_upload", CLI)
client = importlib.util.module_from_spec(module)
module.loader.exec_module(client)


class Ledger:
    def __init__(self):
        self.calls = []
        self.data = {}
        self.fail = None

    def send(self, agent, token, target, body):
        self.calls.append(target)
        if self.fail == target:
            self.fail = None
            raise client.ClientError("HTTP 503")
        key = (agent, body["idempotencyKey"])
        duplicate = key in self.data
        if duplicate and self.data[key] != body:
            raise client.ClientError("HTTP 409 idempotency_conflict")
        self.data[key] = body
        workspace = {"projectId":body["projectId"],"target":target,"jobId":"job","fileId":"file",
                     "versionId":"ver","approvalId":"review"}
        if "completionDigest" in body:
            workspace["completionDigest"] = body["completionDigest"]
        return {"id":"upl-unsupported" if token != "fixture" else "upl_1122", "status":200 if duplicate else 201,
                "agent":agent,"duplicate":duplicate,"workspace":workspace}


class Finish(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.dir = Path(self.temp.name)
        self.path = self.dir/"complete.json"
        self.config = self.dir/"agent.env"
        self.config.write_text("NOOR_AGENT=codex\nNOOR_UPLOAD_TOKEN_CODEX=fixture\n")
        self.file = self.dir/"actual.txt"
        self.file.write_text("first verified result")
        self.data = {"eventId":"build-001", "visibility":"workspace","projectId":"project-a","projectName":"实测",
                     "instruction":{"title":"指令","text":"请复核交付件"},"result":{"title":"交接","text":"已复核"},
                     "artifacts":[{"id":"report","title":"原件","file":self.file.name}]}
        self.ledger = Ledger()

    def send(self):
        self.path.write_text(json.dumps(self.data,ensure_ascii=False))
        with contextlib.redirect_stderr(StringIO()):
            return client.finish(self.path,self.config,"codex","fixture",self.ledger.send)

    def test_partial_retry_and_modified_files(self):
        self.ledger.fail="artifact"
        with self.assertRaisesRegex(client.ClientError, "503"):
            self.send()
        self.file.write_text("changed timestamp")
        with self.assertRaisesRegex(client.ClientError, "409"):
            self.send()
        self.assertEqual(self.ledger.calls,["handoff","artifact","handoff"])
        self.file.write_text("first verified result")
        result=self.send()
        self.assertTrue(result["handoff"]["duplicate"])
        self.assertEqual(result["artifacts"][0]["upload"]["status"],201)
        self.assertTrue(self.send()["artifacts"][0]["upload"]["duplicate"])
        self.assertEqual(len(self.ledger.data),2)
        self.data["artifacts"]=[]
        with self.assertRaisesRegex(client.ClientError,"409"):
            self.send()

    def test_all_inputs_checked_before_first_request(self):
        missing = self.dir/"unknown"
        self.data["artifacts"][0]["file"]=str(missing)
        for value in (str(missing),str(self.config)):
            self.data["artifacts"][0]["file"]=value
            with self.assertRaises(client.ClientError):
                self.send()
        self.data["artifacts"]=[]
        self.data["jobId"]="ct_job_abc"
        with self.assertRaises(client.ClientError):
            self.send()
        self.assertEqual(self.ledger.calls,[])
        del self.data["instruction"]
        self.send()
        self.assertEqual(next(iter(self.ledger.data.values()))["jobId"],"ct_job_abc")

    def test_collision_and_identity(self):
        self.data["artifacts"]*=2
        with self.assertRaises(client.ClientError):
            self.send()
        self.data["artifacts"]=[]
        self.data["agent"]="antigravity"
        with self.assertRaises(client.ClientError):
            self.send()
        self.assertEqual(self.ledger.calls,[])

    def test_run_returns_failed_child_status_before_any_submit(self):
        command=[sys.executable,str(CLI),"--config",str(self.config),"run","--manifest",str(self.path),
                 "--",sys.executable,"-c","raise SystemExit(7)"]
        proc=subprocess.run(command,capture_output=True)
        self.assertEqual(proc.returncode,7)
        self.assertFalse(proc.stdout)
        self.assertNotIn(b"fixture",proc.stderr)

    def test_run_only_passes_explicit_argv_and_publishes_after_success(self):
        self.path.write_text(json.dumps(self.data,ensure_ascii=False))
        self.file.unlink()
        literal="$(touch should-not-execute)"
        cmd=[sys.executable,"-c","from pathlib import Path; import sys; Path(sys.argv[1]).write_text(sys.argv[2])",
             str(self.file),literal]
        out=StringIO()
        with patch.dict(os.environ,{"NOOR_AGENT":"codex","NOOR_UPLOAD_TOKEN_CODEX":"fixture"}):
            with patch.object(client,"submit",side_effect=self.ledger.send),contextlib.redirect_stdout(out):
                argv=["--config",str(self.config),"run","--manifest",str(self.path),"--",*cmd]
                # Child output goes to the caller's stderr file descriptor.
                with tempfile.TemporaryFile(mode="w+") as diagnostics,contextlib.redirect_stderr(diagnostics):
                    self.assertEqual(client.main(argv),0)
                    diagnostics.seek(0)
                    errors=diagnostics.read()
        self.assertEqual(self.file.read_text(),literal)
        self.assertEqual(json.loads(out.getvalue())["artifacts"][0]["id"],"report")
        self.assertIn("验收通过",errors)
        self.assertNotIn("fixture",errors+out.getvalue())
        self.assertNotIn(literal,errors+out.getvalue())


if __name__ == "__main__":
    unittest.main()
