#!/usr/bin/env python3
"""Local test of deploy/tls-ask-union.py with two fake asks on loopback (no server, no network beyond 127.0.0.1).
   python3 deploy/test-tls-ask-union.py     -> exit 0 = all cases pass"""
import os
import re
import subprocess
import sys
import threading
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
OLD_RE = re.compile(r"^(([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)?crm|portal|oldorff\.portal)\.scalepoint-ventures\.com$")  # permissive, like the old ask
NEW_OK = {"crm.scalepoint-ventures.com", "acme.crm.scalepoint-ventures.com"}  # apex + one existing workspace


def fake(port, allowed):
    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            d = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("domain", [""])[0]
            self.send_response(200 if allowed(d) else 404)
            self.end_headers()

        def log_message(self, *a):
            pass
    s = HTTPServer(("127.0.0.1", port), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def ask(port, domain):
    try:
        return urllib.request.urlopen(f"http://127.0.0.1:{port}/ask?domain={urllib.parse.quote(domain)}", timeout=5).status
    except urllib.error.HTTPError as e:
        return e.code


class UnionAsk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.old = fake(15555, lambda d: OLD_RE.match(d) is not None)
        cls.new = fake(13110, lambda d: d in NEW_OK)
        env = dict(os.environ, OLD_ASK_URL="http://127.0.0.1:15555/check", NEW_ASK_URL="http://127.0.0.1:13110/internal/tls-ask", UNION_PORT="13120")
        cls.proc = subprocess.Popen([sys.executable, os.path.join(HERE, "tls-ask-union.py")], env=env)
        time.sleep(1.0)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.old.shutdown()
        cls.new.shutdown()

    def test_portal_hosts_get_the_old_decision(self):
        for h in ("portal.scalepoint-ventures.com", "oldorff.portal.scalepoint-ventures.com", "PORTAL.scalepoint-ventures.com"):
            self.assertEqual(ask(13120, h), 200, h)

    def test_new_crm_hosts_only_for_existing_workspaces(self):
        self.assertEqual(ask(13120, "crm.scalepoint-ventures.com"), 200)
        self.assertEqual(ask(13120, "acme.crm.scalepoint-ventures.com"), 200)
        for h in ("nothing-1.crm.scalepoint-ventures.com", "zzz-unknown.crm.scalepoint-ventures.com", "spv.crm.scalepoint-ventures.com", "app.crm.scalepoint-ventures.com"):
            self.assertEqual(ask(13120, h), 403, h)  # the old ask alone would have approved these

    def test_everything_else_is_refused(self):
        for h in ("x.go.crm.scalepoint-ventures.com", "evil.example", ""):
            self.assertEqual(ask(13120, h), 403, repr(h))


if __name__ == "__main__":
    unittest.main(verbosity=2)
