import unittest
from unittest.mock import patch

from src.server import Server


class FakeHttpServer:
    def serve_forever(self):
        return None


class FakeThread:
    def __init__(self, target, name, daemon):
        self.target = target
        self.name = name
        self.daemon = daemon
        self.started = False

    def start(self):
        self.started = True


class ServerDashboardTests(unittest.TestCase):
    def test_start_dashboard_server_opens_dashboard_when_enabled(self):
        opened = []
        server = Server(
            log=lambda message: None,
            Error=None,
            dashboard_auto_open=True,
            browser_opener=opened.append,
        )

        with patch("src.server.ThreadingHTTPServer", return_value=FakeHttpServer()), patch(
            "src.server.threading.Thread", FakeThread
        ):
            server.start_dashboard_server(websocket_port=1100, preferred_port=1101)

        self.assertEqual(opened, ["http://127.0.0.1:1101"])

    def test_start_dashboard_server_does_not_open_dashboard_when_disabled(self):
        opened = []
        server = Server(
            log=lambda message: None,
            Error=None,
            dashboard_auto_open=False,
            browser_opener=opened.append,
        )

        with patch("src.server.ThreadingHTTPServer", return_value=FakeHttpServer()), patch(
            "src.server.threading.Thread", FakeThread
        ):
            server.start_dashboard_server(websocket_port=1100, preferred_port=1101)

        self.assertEqual(opened, [])


if __name__ == "__main__":
    unittest.main()
