#!/usr/bin/env python3
"""Hermetic test of billing-test-run.sh t21 against a local fake of POST /v1/accounts.
The real growth-os-billing answers 201 for a new AND an existing account (main.py create_account).
   python3 deploy/test-billing-test-run.py"""
import http.server, json, os, subprocess, tempfile, threading, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
STATE = {"status": 201, "acc": ["acc_1", "acc_1"], "te": ["2026-12-21T00:00:00Z", "2026-12-21T00:00:00Z"], "n": 0}


class Fake(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        self.rfile.read(int(self.headers.get("content-length") or 0))
        i = min(STATE["n"], 1); STATE["n"] += 1
        body = json.dumps({"account_id": STATE["acc"][i], "organisation_id": "org_1", "entitlement": {"trial_ends_at": STATE["te"][i]}}).encode()
        self.send_response(STATE["status"]); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(body)


class T21(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.secret = tempfile.NamedTemporaryFile("w", delete=False); cls.secret.write("test-secret"); cls.secret.close(); os.chmod(cls.secret.name, 0o600)

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown(); os.unlink(cls.secret.name)

    def run21(self, *extra, status=201, acc=("acc_1", "acc_1"), te=("2026-12-21T00:00:00Z",) * 2):
        STATE.update(status=status, acc=list(acc), te=list(te), n=0)
        env = {**os.environ, "BILLING": f"http://127.0.0.1:{self.srv.server_address[1]}", "SECRET_FILE": self.secret.name}
        p = subprocess.run(["bash", os.path.join(HERE, "billing-test-run.sh"), "t21", "ws-1", *extra], env=env, capture_output=True, text=True, timeout=60)
        return p.returncode, p.stdout + p.stderr

    def test_201_on_repeat_is_a_pass(self):
        rc, out = self.run21()
        self.assertEqual(rc, 0, out); self.assertIn("PASS  T21 both calls answer 2xx (201, 201)", out); self.assertNotIn("FAIL", out)

    def test_200_also_passes(self):
        rc, out = self.run21(status=200)
        self.assertEqual(rc, 0, out)

    def test_stored_account_id_matches(self):
        rc, out = self.run21("acc_1"); self.assertEqual(rc, 0, out); self.assertIn("= the CRM's stored id", out)
        rc, out = self.run21("acc_other"); self.assertEqual(rc, 1, out)

    def test_new_account_on_repeat_fails(self):
        rc, out = self.run21(acc=("acc_1", "acc_2")); self.assertEqual(rc, 1, out); self.assertIn("account_id differs", out)

    def test_restarted_trial_fails(self):
        rc, out = self.run21(te=("2026-12-21T00:00:00Z", "2026-12-28T00:00:00Z")); self.assertEqual(rc, 1, out)

    def test_non_2xx_fails(self):
        rc, out = self.run21(status=500); self.assertEqual(rc, 1, out); self.assertIn("expected 2xx", out)


if __name__ == "__main__":
    unittest.main()
