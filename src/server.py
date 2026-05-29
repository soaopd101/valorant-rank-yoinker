import json
import logging
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from websocket_server import WebsocketServer

from src.constants import version

logging.getLogger('websocket_server.websocket_server').disabled = True

# websocket.enableTrace(True)

class Server:
    def __init__(self, log, Error, dashboard_auto_open=True, browser_opener=None):
        self.Error = Error
        self.log = log
        self.lastMessages = {}
        self.dashboard_port = None
        self.dashboard_server = None
        self.dashboard_auto_open = dashboard_auto_open
        self.browser_opener = browser_opener or (lambda url: webbrowser.open(url, new=2))

    def start_server(self):
        port = None
        try:
            # print(self.lastMessage)
            with open("config.json", "r") as conf:
                config = json.load(conf)
                port = config["port"]
                self.dashboard_auto_open = config.get("dashboard", {}).get(
                    "auto_open",
                    self.dashboard_auto_open,
                )
            self.server = WebsocketServer(host="0.0.0.0", port=port)
            # server = websocket.WebSocketApp("wss://localhost:1100", on_open=on_open, on_message=on_message, on_close=on_close)
            self.server.set_fn_new_client(self.handle_new_client)
            self.server.run_forever(threaded=True)
            self.start_dashboard_server(websocket_port=port, preferred_port=port + 1)
        except Exception as e:
            self.Error.PortError(port)

    def start_dashboard_server(self, websocket_port, preferred_port):
        web_root = Path(__file__).resolve().parent.parent / "web"
        if not web_root.exists():
            self.log(f"Dashboard directory not found: {web_root}")
            return

        class DashboardHandler(SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(web_root), **kwargs)

            def do_GET(self):
                if self.path.split("?", 1)[0] == "/runtime-config.js":
                    body = (
                        "window.OPD1_DASHBOARD_CONFIG = "
                        + json.dumps({"websocketPort": websocket_port})
                        + ";"
                    ).encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "application/javascript; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return
                return super().do_GET()

            def log_message(self, format, *args):
                return

        for port in range(preferred_port, preferred_port + 20):
            try:
                httpd = ThreadingHTTPServer(("127.0.0.1", port), DashboardHandler)
            except OSError:
                continue

            self.dashboard_server = httpd
            self.dashboard_port = port
            thread = threading.Thread(
                target=httpd.serve_forever,
                name="DashboardHTTPServer",
                daemon=True,
            )
            thread.start()
            self.log(f"Dashboard running at {self.dashboard_url()}")
            self.open_dashboard()
            return

        self.log("Dashboard server could not find an available local port")

    def dashboard_url(self):
        if self.dashboard_port is None:
            return None
        return f"http://127.0.0.1:{self.dashboard_port}"

    def open_dashboard(self):
        url = self.dashboard_url()
        if not self.dashboard_auto_open or not url:
            return

        try:
            self.browser_opener(url)
            self.log(f"Dashboard opened at {url}")
        except Exception as exc:
            self.log(f"Dashboard could not be opened automatically: {exc}")

    def handle_new_client(self, client, server):
        self.send_payload("version",{
            "core": version
        })
        for key in self.lastMessages:
            if key not in ["chat","version"]:
                self.send_message(self.lastMessages[key])

    def send_message(self, message):
        self.server.send_message_to_all(message)

    def send_payload(self, type, payload):
        payload["type"] = type
        msg_str = json.dumps(payload)
        self.lastMessages[type] = msg_str
        self.server.send_message_to_all(msg_str)
