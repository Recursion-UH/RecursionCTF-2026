import sys
import os
import unittest
from pathlib import Path
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "bot"))
os.environ["BOT_SECRET"] = "test-bot-secret"
try:
    import worker
    WORKER_IMPORT_ERROR = None
except ModuleNotFoundError as error:
    worker = None
    WORKER_IMPORT_ERROR = error


class CapturingOptions:
    def __init__(self):
        self.preferences = {}

    def set_preference(self, name, value):
        self.preferences[name] = value


@unittest.skipIf(
    worker is None,
    f"worker dependencies unavailable: {WORKER_IMPORT_ERROR}",
)
class BrowserWorkerTests(unittest.TestCase):
    def test_browser_proxy_is_optional_by_default(self):
        with patch.object(worker, "BROWSER_HTTP_PROXY", ""):
            options = CapturingOptions()
            worker.configure_browser_proxy(options)

        self.assertEqual(options.preferences, {})

    def test_browser_proxy_routes_http_and_https_without_direct_fallback(self):
        with patch.object(worker, "BROWSER_HTTP_PROXY", "http://egress-proxy:3128"):
            with patch.object(
                worker,
                "BROWSER_NO_PROXY",
                "web,localhost,127.0.0.1",
            ):
                options = CapturingOptions()
                worker.configure_browser_proxy(options)

        self.assertEqual(options.preferences, {
            "network.proxy.type": 1,
            "network.proxy.http": "egress-proxy",
            "network.proxy.http_port": 3128,
            "network.proxy.ssl": "egress-proxy",
            "network.proxy.ssl_port": 3128,
            "network.proxy.no_proxies_on": "web,localhost,127.0.0.1",
            "network.proxy.failover_direct": False,
        })

    def test_invalid_browser_proxy_fails_closed(self):
        for proxy_url in (
            "https://egress-proxy:3128",
            "http://egress-proxy",
            "not a URL",
        ):
            with self.subTest(proxy_url=proxy_url):
                with patch.object(worker, "BROWSER_HTTP_PROXY", proxy_url):
                    with self.assertRaises(ValueError):
                        worker.configure_browser_proxy(CapturingOptions())
