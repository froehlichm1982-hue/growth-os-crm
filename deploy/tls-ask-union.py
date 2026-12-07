#!/usr/bin/env python3
"""Union ask for Caddy on-demand TLS (CUTOVER-PLAN.md, appendix A). Standard library only, loopback only.

Caddy calls  GET http://127.0.0.1:3120/ask?domain=<host>  and issues a certificate only on HTTP 200.
  * the exact PORTAL_HOSTS      -> the OLD ask (OLD_ASK_URL, default http://127.0.0.1:5555/check): the portal keeps today's decision
  * everything else             -> the NEW ask (NEW_ASK_URL, default http://127.0.0.1:3110/internal/tls-ask):
                                   crm. and <workspace>.crm. only for a workspace that exists
Anything else (empty domain, a failing or unreachable ask) is refused with 403: no certificate is better than a wrong one.

Environment (all optional):
  PORTAL_HOSTS   comma-separated exact FQDNs of the portal Caddy blocks (OS Lead sets the verified list)
                 default: portal.scalepoint-ventures.com,oldorff.portal.scalepoint-ventures.com
  OLD_ASK_URL    the CURRENT global ask URL (verify in the Caddyfile before GO)
  NEW_ASK_URL    the new stack's ask endpoint
  UNION_PORT     listen port on 127.0.0.1 (default 3120)
"""
import os
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

OLD = os.environ.get("OLD_ASK_URL", "http://127.0.0.1:5555/check")
NEW = os.environ.get("NEW_ASK_URL", "http://127.0.0.1:3110/internal/tls-ask")
PORT = int(os.environ.get("UNION_PORT", "3120"))
PORTAL_HOSTS = {h.strip().lower() for h in os.environ.get(
    "PORTAL_HOSTS", "portal.scalepoint-ventures.com,oldorff.portal.scalepoint-ventures.com").split(",") if h.strip()}


def ok(url, domain):
    try:
        with urllib.request.urlopen(f"{url}{'&' if '?' in url else '?'}domain={urllib.parse.quote(domain)}", timeout=3) as r:
            return r.status == 200
    except Exception:
        return False


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        domain = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("domain", [""])[0]
        d = domain.strip().lower().rstrip(".")
        if not d:
            allowed = False
        elif d in PORTAL_HOSTS:
            allowed = ok(OLD, d)  # portal: exactly the decision it gets today
        else:
            allowed = ok(NEW, d)  # crm. and *.crm.: only existing workspaces
        self.send_response(200 if allowed else 403)
        self.end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
