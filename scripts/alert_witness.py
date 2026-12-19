"""Record the Grafana delivery lifecycle inside the local replay network."""

from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
import json


class Witness(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/grafana":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 65536:
                self.send_error(413)
                return
            payload = json.loads(self.rfile.read(length))
            notices = []
            for alert in payload["alerts"]:
                labels = alert["labels"]
                if labels.get("project") == "signix":
                    notices.append({
                        "alert": labels["alertname"], "team": labels["team"], "severity": labels["severity"],
                        "status": alert["status"], "starts_at": alert["startsAt"], "ends_at": alert["endsAt"],
                    })
        except (TypeError, ValueError, KeyError):
            self.send_error(400)
            return
        print(json.dumps({
            "received_at": datetime.now(timezone.utc).isoformat(),
            "group_key": payload.get("groupKey"),
            "alerts": notices,
        }), flush=True)
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    HTTPServer(("0.0.0.0", 8081), Witness).serve_forever()
