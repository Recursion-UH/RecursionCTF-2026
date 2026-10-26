import contextlib
import io
import json
import os
import sys
import time
import unittest
from pathlib import Path


os.environ["BOT_SECRET"] = "test-bot-secret"
sys.path.insert(0, str(Path(__file__).parents[1] / "src" / "web"))
import app as web


class OperationalTelemetryTests(unittest.TestCase):
    def setUp(self):
        with web.state_lock:
            web.reports.clear()
            web.pending.clear()
            web.telemetry_counts.update(completed=0, failed=0, last_completion=0)
        self.client = web.app.test_client()
        self.headers = {"X-Bot-Secret": web.BOT_SECRET}

    def test_private_endpoint_requires_bot_auth(self):
        self.assertEqual(self.client.get("/api/bot/telemetry").status_code, 403)
        response = self.client.get("/api/bot/telemetry", headers=self.headers)
        self.assertEqual(response.status_code, 200)

    def test_queue_snapshot_excludes_report_and_identity(self):
        web.reports["test"] = {
            "id": "test",
            "report": "PRIVATE_REPORT_SENTINEL",
            "status": "queued",
            "created": time.time() - 30,
            "attempts": 0,
        }
        web.pending.append("test")

        response = self.client.get("/api/bot/telemetry", headers=self.headers)
        data = response.get_json()

        self.assertEqual(data["queue_depth"], 1)
        self.assertGreaterEqual(data["oldest_pending_seconds"], 29)
        self.assertNotIn("PRIVATE_REPORT_SENTINEL", response.get_data(as_text=True))

    def test_completion_is_counted_once_and_events_exclude_content(self):
        web.reports["test"] = {
            "id": "test",
            "report": "PRIVATE_REPORT_SENTINEL",
            "status": "reviewing",
            "created": time.time(),
            "attempts": 1,
        }
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.client.post("/api/bot/complete/test", headers=self.headers)
            self.client.post("/api/bot/complete/test", headers=self.headers)

        events = output.getvalue().splitlines()
        self.assertEqual(web.telemetry_counts["completed"], 1)
        self.assertEqual(len(events), 1)
        self.assertEqual(json.loads(events[0])["event"], "runner_completed")
        self.assertNotIn("PRIVATE_REPORT_SENTINEL", events[0])


if __name__ == "__main__":
    unittest.main()
