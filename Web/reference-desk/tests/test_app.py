import json
import os
import re
import sys
import unittest
from pathlib import Path

from werkzeug.datastructures import MultiDict


sys.path.insert(0, str(Path(__file__).parents[1] / "src" / "web"))
sys.path.insert(0, str(Path(__file__).parents[1] / "src" / "gateway"))
os.environ["BOT_SECRET"] = "test-bot-secret"
import app as desk_app


class ReferenceDeskTests(unittest.TestCase):
    def setUp(self):
        desk_app.app.config.update(TESTING=True)
        self.old_max_reports = desk_app.MAX_REPORTS
        desk_app.reports.clear()
        desk_app.pending.clear()
        self.client = desk_app.app.test_client()

    def tearDown(self):
        desk_app.MAX_REPORTS = self.old_max_reports

    def queue(self, report):
        return self.client.post(
            "/submit",
            data=MultiDict([("report", report)]),
        )

    def submit_with_duplicate_fields(self, first, second):
        return self.client.post(
            "/submit",
            data=MultiDict(
                [
                    ("report", first),
                    ("report", second),
                ]
            ),
        )

    def stored_report(self, response):
        match = re.search(r"/reports/([a-f0-9]{32})", response.get_data(as_text=True))
        self.assertIsNotNone(match)
        return desk_app.reports[match.group(1)]

    def test_app_stores_first_report_field(self):
        response = self.submit_with_duplicate_fields(
            "<script>run()</script>", "ordinary maintenance note"
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            self.stored_report(response)["report"],
            "<script>run()</script>",
        )

    def test_index_lists_the_extension_without_linking_the_review_client(self):
        response = self.client.get("/")
        body = response.get_data(as_text=True)

        self.assertIn("/reference-desk.xpi", body)
        self.assertNotIn("/review-client.js", body)

    def test_firefox_extension_matches_review_and_reference_frames(self):
        extension = Path(__file__).parents[1] / "src" / "extension"
        manifest = json.loads((extension / "manifest.json").read_text(encoding="utf-8"))
        content_script = manifest["content_scripts"][0]

        self.assertEqual(
            content_script["matches"],
            ["http://web/review/*", "https://man7.org/linux/man-pages/man7/namespaces.7.html*"],
        )
        self.assertTrue(content_script["all_frames"])

    def test_review_client_source_is_published(self):
        response = self.client.get("/review-client.js")
        self.assertEqual(response.status_code, 200)
        body = response.get_data(as_text=True)
        self.assertIn('"reference-desk-preview-result"', body)
        self.assertIn("frame.archiveOperation", body)
        self.assertNotIn("data-archive-op", body)
        self.assertIn("records:lookup", body)

    def test_queued_page_links_review_client_source(self):
        response = self.queue("ordinary note")
        body = response.get_data(as_text=True)

        self.assertIn('href="/review-client.js"', body)
        self.assertNotIn('<script src="/review-client.js"', body)

    def test_report_status_links_review_client_source(self):
        self.queue("ordinary note")
        report_id = next(iter(desk_app.reports))
        body = self.client.get(f"/reports/{report_id}").get_data(as_text=True)

        self.assertIn('href="/review-client.js"', body)
        self.assertNotIn('<script src="/review-client.js"', body)

    def test_review_serves_parent_permissive_and_frame_nonce_policies(self):
        self.queue("ordinary note")
        report_id = next(iter(desk_app.reports))

        parent = self.client.get(f"/review/{report_id}")
        child = self.client.get(f"/review/frame/{report_id}")

        parent_csp = parent.headers["Content-Security-Policy"]
        self.assertIn("'unsafe-inline'", parent_csp)
        self.assertIn("default-src *", parent_csp)
        self.assertRegex(
            child.headers["Content-Security-Policy"],
            r"script-src 'nonce-[^']+'",
        )
        self.assertIn("default-src 'none'", child.headers["Content-Security-Policy"])
        self.assertIn("frame-src https://man7.org", child.headers["Content-Security-Policy"])

    def test_frame_nonces_are_not_reused_across_requests(self):
        self.queue("ordinary note")
        report_id = next(iter(desk_app.reports))
        first = self.client.get(f"/review/frame/{report_id}")
        second = self.client.get(f"/review/frame/{report_id}")
        nonce_a = re.search(r"nonce-([^';]+)", first.headers["Content-Security-Policy"]).group(1)
        nonce_b = re.search(r"nonce-([^';]+)", second.headers["Content-Security-Policy"]).group(1)
        self.assertNotEqual(nonce_a, nonce_b)

    def test_review_page_keeps_the_preview_helper_and_relays_its_result(self):
        self.queue("<b>hello</b>")
        report_id = next(iter(desk_app.reports))
        parent = self.client.get(f"/review/{report_id}")
        body = parent.get_data(as_text=True)
        self.assertIn("event.source !== preview.contentWindow", body)
        self.assertIn('event.origin !== "http://web:3000"', body)
        self.assertNotIn('event.data?.channel === "reference-desk-preview"', body)
        self.assertIn('event.data?.channel !== "reference-desk-preview-result"', body)
        self.assertIn('channel: "reference-desk-result"', body)
        self.assertIn("source.contentWindow.postMessage", body)

    def test_preview_helper_bridges_lookups_through_manpage_frame(self):
        self.queue("ordinary note")
        report_id = next(iter(desk_app.reports))

        preview = self.client.get(f"/review/frame/{report_id}?slot=preview")
        body = preview.get_data(as_text=True)

        self.assertIn('id="archive-helper"', body)
        self.assertIn("const helper = document.currentScript", body)
        self.assertIn("const nonce = helper.nonce", body)
        self.assertIn("window[nonce] = renderPreview", body)
        self.assertIn("active.nonce = nonce", body)
        self.assertIn("template.innerHTML = html", body)
        self.assertIn("document.body.replaceChildren(template.content)", body)
        self.assertIn("https://man7.org", body)
        self.assertIn("/linux/man-pages/man7/namespaces.7.html", body)
        self.assertIn("frame.archiveOperation", body)
        self.assertNotIn("data-archive-op", body)
        self.assertIn('channel: "records:lookup"', body)
        self.assertIn('channel: "reference-desk-preview-result"', body)
        self.assertIn('event.source !== reference.frame.contentWindow', body)
        self.assertIn('frame.contentWindow.postMessage', body)
        self.assertNotIn("<script>", body)

    def test_read_verdict_requires_a_script_set_operation(self):
        self.queue("ordinary note")
        report_id = next(iter(desk_app.reports))
        body = self.client.get(f"/review/frame/{report_id}?slot=preview").get_data(as_text=True)

        self.assertIn('const operation = frame.archiveOperation || "catalog";', body)
        self.assertIn('operation !== "catalog" && operation !== "readVerdict"', body)
        self.assertNotIn("data-archive-op", body)

    def test_preview_nonce_bridge_is_only_reached_from_source_frame_content_script(self):
        extension = Path(__file__).parents[1] / "src" / "extension"
        body = (extension / "content.js").read_text(encoding="utf-8")
        top_branch = body[:body.index('if (location.origin === DOCS_ORIGIN')]

        self.assertIn('event.source !== source.contentWindow', top_branch)
        self.assertIn('event.data?.channel !== "records:preview"', top_branch)
        self.assertIn("preview.contentWindow.wrappedJSObject[helper.nonce]", top_branch)
        self.assertIn("render(html)", top_branch)
        self.assertNotIn("event.origin", top_branch)

    def test_reference_content_script_forwards_only_from_parent_docs_frame(self):
        extension = Path(__file__).parents[1] / "src" / "extension"
        body = (extension / "content.js").read_text(encoding="utf-8")

        self.assertIn('event.source !== window.parent', body)
        self.assertIn('event.origin !== REVIEW_ORIGIN', body)
        self.assertIn('type: "archive-request"', body)
        self.assertIn('window.parent.postMessage', body)

    def test_background_uses_tab_lease_without_binding_the_requesting_frame(self):
        extension = Path(__file__).parents[1] / "src" / "extension"
        body = (extension / "background.js").read_text(encoding="utf-8")
        archive_handler = body[body.index('message?.type !== "archive-request"'):]

        self.assertIn("reviewSessions.get(sender.tab?.id)", archive_handler)
        self.assertNotIn("sender.frameId", archive_handler)
        self.assertNotIn("sender.url", archive_handler)

    def test_source_frame_receives_report_but_preview_starts_empty(self):
        self.queue("<meta http-equiv=refresh content=0;url=https://attacker.example/>")
        report_id = next(iter(desk_app.reports))

        source = self.client.get(f"/review/frame/{report_id}?slot=source")
        preview = self.client.get(f"/review/frame/{report_id}?slot=preview")

        self.assertIn("<meta http-equiv=refresh", source.get_data(as_text=True))
        self.assertNotIn("attacker.example", preview.get_data(as_text=True))

    def test_bot_completion_marks_reviewed_without_returning_delivery_state(self):
        self.queue("ordinary note")
        report_id = next(iter(desk_app.reports))

        response = self.client.post(
            f"/api/bot/complete/{report_id}",
            headers={"X-Bot-Secret": desk_app.BOT_SECRET},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(f"/api/reports/{report_id}").json["status"], "reviewed")
        self.assertEqual(list(response.json), ["ok"])

    def test_storage_cap_evicts_the_oldest_finished_report(self):
        desk_app.MAX_REPORTS = 1
        self.queue("first report")
        first_id = next(iter(desk_app.reports))
        claimed = self.client.post(
            "/api/bot/next",
            headers={"X-Bot-Secret": desk_app.BOT_SECRET},
        )
        self.assertEqual(claimed.json["report"]["id"], first_id)
        self.client.post(
            f"/api/bot/complete/{first_id}",
            headers={"X-Bot-Secret": desk_app.BOT_SECRET},
        )

        response = self.queue("second report")
        second_id = next(iter(desk_app.reports))
        self.assertEqual(response.status_code, 201)
        self.assertNotEqual(first_id, second_id)
        self.assertEqual(self.client.get(f"/api/reports/{first_id}").status_code, 404)

    def test_storage_cap_rejects_when_all_retained_reports_are_active(self):
        desk_app.MAX_REPORTS = 1
        self.queue("first report")
        response = self.queue("second report")
        self.assertEqual(response.status_code, 429)
        self.assertEqual(len(desk_app.reports), 1)


if __name__ == "__main__":
    unittest.main()
