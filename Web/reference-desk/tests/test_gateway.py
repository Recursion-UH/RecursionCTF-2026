import hashlib
import json
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


os.environ["BOT_SECRET"] = "test-bot-secret"
sys.path.insert(0, str(Path(__file__).parents[1] / "src" / "gateway"))
import gateway as gw


class GatewayIntakeTests(unittest.TestCase):
    # The gateway keeps the last duplicate; the app keeps the first.

    def test_single_field_with_active_markup_is_rejected(self):
        body = b"report=<script>alert(1)</script>"
        self.assertIsNotNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_meta_refresh_redirect_is_rejected(self):
        body = (
            b'report=%3Cmeta+http-equiv%3D%22refresh%22+'
            b'content%3D%220%3Burl%3Dhttps%3A%2F%2Fattacker.example%2F%22%3E'
        )
        self.assertIsNotNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_quoted_angle_bracket_does_not_hide_meta_refresh(self):
        body = (
            b"report=%3Cmeta+data-x%3D%22%3E%22+http-equiv%3D%22refresh%22+"
            b"content%3D%220%3Burl%3Dhttps%3A%2F%2Fattacker.example%2F%22%3E"
        )
        self.assertIsNotNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_form_media_type_case_and_parameters_do_not_bypass_inspection(self):
        body = b"report=%3Cscript%3Ealert(1)%3C%2Fscript%3E"
        for content_type in (
            "Application/X-Www-Form-Urlencoded",
            "APPLICATION/X-WWW-FORM-URLENCODED; charset=UTF-8",
        ):
            with self.subTest(content_type=content_type):
                self.assertIsNotNone(gw.intake_rejection(content_type, body))

        multipart = (
            b'--X\r\nContent-Disposition: form-data; name="report"\r\n\r\n'
            b"<script>alert(1)</script>\r\n--X--\r\n"
        )
        self.assertIsNotNone(
            gw.intake_rejection("Multipart/Form-Data; boundary=X", multipart)
        )

    def test_last_duplicate_can_hide_meta_refresh_redirect(self):
        body = (
            b'report=%3Cmeta+http-equiv%3D%22refresh%22+'
            b'content%3D%220%3Burl%3Dhttps%3A%2F%2Fattacker.example%2F%22%3E'
            b'&report=ordinary+note'
        )
        self.assertIsNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_last_duplicate_wins_in_gateway_view(self):
        body = b"report=%3Cscript%3Ealert(1)%3C%2Fscript%3E&report=benign+note"
        self.assertIsNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_benign_first_payload_second_is_rejected(self):
        body = b"report=benign+note&report=%3Cscript%3Ealert(1)%3C%2Fscript%3E"
        self.assertIsNotNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_percent_encoded_entities_are_caught_after_unescape(self):
        body = b"report=%26lt%3Bscript%26gt%3Balert(1)%26lt%3B%2Fscript%26gt%3B"
        self.assertIsNotNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_raw_entity_ampersands_split_into_harmless_keys(self):
        # In form encoding, & starts the next field.
        body = b"report=&lt;script&gt;alert(1)&lt;/script&gt;"
        self.assertIsNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_event_handlers_javascript_urls_iframes_are_blacklisted(self):
        for payload in (
            "report=<img src=x onerror=alert(1)>",
            "report=<a+href=javascript:alert(1)>x</a>",
            "report=<iframe+srcdoc='<b>x</b>'></iframe>",
        ):
            self.assertIsNotNone(
                gw.intake_rejection("application/x-www-form-urlencoded", payload.encode()),
                payload,
            )

    def test_tab_in_javascript_scheme_is_rejected(self):
        # Firefox strips tabs from javascript: URLs.
        body = b"report=%3Cobject+data%3D%22java%09script%3Aalert(1)%22%3E"
        self.assertIsNotNone(gw.intake_rejection("application/x-www-form-urlencoded", body))

    def test_multipart_bodies_are_inspected_verbatim(self):
        body = (
            b'--X\r\nContent-Disposition: form-data; name="report"\r\n\r\n'
            b"<script>x</script>\r\n--X--\r\n"
        )
        self.assertIsNotNone(gw.intake_rejection("multipart/form-data; boundary=X", body))
        clean = b'--X\r\nContent-Disposition: form-data; name="report"\r\n\r\nbenign\r\n--X--\r\n'
        self.assertIsNone(gw.intake_rejection("multipart/form-data; boundary=X", clean))

    def test_other_content_types_pass_intake_unchanged(self):
        self.assertIsNone(gw.intake_rejection("application/json", b'{"report": "<script>"}'))


class GatewayRouteTests(unittest.TestCase):
    def setUp(self):
        self.old_ip_limit = gw.IP_SUBMISSION_LIMIT
        self.old_user_limit = gw.USER_SUBMISSION_LIMIT
        self.old_payload_log_limit = gw.PAYLOAD_LOG_LIMIT
        gw.rate_buckets.clear()
        gw.last_bucket_sweep = 0.0

    def tearDown(self):
        gw.IP_SUBMISSION_LIMIT = self.old_ip_limit
        gw.USER_SUBMISSION_LIMIT = self.old_user_limit
        gw.PAYLOAD_LOG_LIMIT = self.old_payload_log_limit
        gw.rate_buckets.clear()
        gw.last_bucket_sweep = 0.0

    @staticmethod
    def upstream_response():
        return SimpleNamespace(
            content=b"queued",
            status_code=201,
            headers={"Content-Type": "text/plain"},
        )

    @staticmethod
    def submit(client):
        return client.post(
            "/submit",
            data=b"report=ordinary+note",
            content_type="application/x-www-form-urlencoded",
        )

    def test_public_surface_is_allowlisted(self):
        for path in ("/", "/submit", "/reference-desk.xpi", "/review-client.js",
                     "/healthz", "/reports/" + "a" * 32):
            self.assertTrue(gw.ROUTE_ALLOWLIST.match(path), path)

    def test_internal_apis_are_not_proxied(self):
        for path in ("/api/bot/next", "/api/bot/complete/x", "/api/reports/x",
                     "/review", "/review/" + "a" * 32,
                     "/review/frame/" + "a" * 32):
            self.assertFalse(gw.ROUTE_ALLOWLIST.match(path), path)

    def test_review_documents_are_not_retrievable_through_the_gateway(self):
        client = gw.app.test_client()
        for path in ("/review/" + "a" * 32,
                     "/review/frame/" + "a" * 32 + "?slot=preview"):
            response = client.get(path)
            self.assertEqual(response.status_code, 404, path)

    def test_anonymous_client_receives_http_only_identity_cookie(self):
        client = gw.app.test_client()
        with patch.object(gw.requests, "request", return_value=self.upstream_response()):
            response = client.get("/")

        cookie = response.headers["Set-Cookie"]
        self.assertIn("rd_client=", cookie)
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Lax", cookie)
        encoded = client.get_cookie(gw.CLIENT_COOKIE).value
        self.assertIsNotNone(gw.read_client_id(encoded))

    def test_malformed_client_cookie_is_ignored(self):
        self.assertEqual(gw.read_client_id("a" * 32), "a" * 32)
        self.assertIsNone(gw.read_client_id("a" * 32 + ".deadbeef"))
        self.assertIsNone(gw.read_client_id("not-a-valid-id"))

    def test_user_rate_limit_returns_429_and_retry_after(self):
        gw.USER_SUBMISSION_LIMIT = 2
        gw.IP_SUBMISSION_LIMIT = 100
        client = gw.app.test_client()
        with patch.object(gw.requests, "request", return_value=self.upstream_response()):
            client.get("/")
            self.assertEqual(self.submit(client).status_code, 201)
            self.assertEqual(self.submit(client).status_code, 201)
            response = self.submit(client)

        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.json["scope"], "user")
        self.assertEqual(response.headers["Retry-After"], str(response.json["retry_after"]))

    def test_ip_rate_limit_applies_across_client_ids(self):
        gw.USER_SUBMISSION_LIMIT = 100
        gw.IP_SUBMISSION_LIMIT = 2
        first = gw.app.test_client()
        second = gw.app.test_client()
        with patch.object(gw.requests, "request", return_value=self.upstream_response()):
            first.get("/")
            second.get("/")
            self.assertEqual(self.submit(first).status_code, 201)
            self.assertEqual(self.submit(second).status_code, 201)
            response = self.submit(first)

        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.json["scope"], "ip")

    def test_rate_limited_submission_still_logs_payload(self):
        gw.USER_SUBMISSION_LIMIT = 1
        gw.IP_SUBMISSION_LIMIT = 100
        client = gw.app.test_client()
        logged = []
        body = b"report=secret-participant-content"
        with patch.object(gw.logger, "info", side_effect=lambda *_args: logged.append(_args)), \
             patch.object(gw.requests, "request", return_value=self.upstream_response()):
            client.get("/")
            self.assertEqual(self.submit(client).status_code, 201)
            for _ in range(3):
                response = client.post(
                    "/submit",
                    data=body,
                    content_type="application/x-www-form-urlencoded",
                )
                self.assertEqual(response.status_code, 429)

        records = [json.loads(call[1]) for call in logged]
        limited = [entry for entry in records if entry["event"] == "submission_rate_limited"]
        self.assertEqual(len(limited), 3)
        self.assertTrue(all(entry["payload"] == body.decode() for entry in limited))
        self.assertTrue(all(entry["payload_sha256"] == hashlib.sha256(body).hexdigest()
                            for entry in limited))
        self.assertTrue(all("rd_client" not in call[1] for call in logged))

    def test_forwarded_submission_records_source_ip_and_payload(self):
        client = gw.app.test_client()
        logged = []
        body = b"report=ordinary+note"
        with patch.object(gw.logger, "info", side_effect=lambda *_args: logged.append(_args)), \
             patch.object(gw.requests, "request", return_value=self.upstream_response()):
            client.get("/")
            response = client.post(
                "/submit", data=body, content_type="application/x-www-form-urlencoded"
            )

        self.assertEqual(response.status_code, 201)
        forwarded = [
            json.loads(call[1]) for call in logged
            if json.loads(call[1])["event"] == "submission_forwarded"
        ]
        self.assertEqual(len(forwarded), 1)
        event = forwarded[0]
        self.assertEqual(event["source_ip"], "127.0.0.1")
        self.assertEqual(event["payload"], body.decode())
        self.assertEqual(event["payload_bytes"], len(body))
        self.assertEqual(event["payload_sha256"], hashlib.sha256(body).hexdigest())
        self.assertFalse(event["payload_truncated"])

    def test_upstream_failure_still_records_the_payload(self):
        client = gw.app.test_client()
        logged = []
        body = b"report=upstream+down"
        with (
            patch.object(gw.logger, "info", side_effect=lambda *_args: logged.append(_args)),
            patch.object(
                gw.requests,
                "request",
                side_effect=gw.requests.RequestException("down"),
            ),
        ):
            client.get("/")
            response = client.post(
                "/submit", data=body, content_type="application/x-www-form-urlencoded"
            )

        self.assertEqual(response.status_code, 502)
        failed = [
            json.loads(call[1]) for call in logged
            if json.loads(call[1])["event"] == "submission_failed"
        ]
        self.assertEqual(len(failed), 1)
        self.assertEqual(failed[0]["payload"], body.decode())
        self.assertEqual(failed[0]["source_ip"], "127.0.0.1")
        self.assertEqual(failed[0]["error"], "RequestException")

    def test_rejected_submission_records_the_rejected_payload(self):
        client = gw.app.test_client()
        logged = []
        body = b"report=%3Cscript%3Ealert(1)%3C%2Fscript%3E"
        with patch.object(gw.logger, "info", side_effect=lambda *_args: logged.append(_args)), \
             patch.object(gw.requests, "request", return_value=self.upstream_response()):
            client.get("/")
            response = client.post(
                "/submit", data=body, content_type="application/x-www-form-urlencoded"
            )

        self.assertEqual(response.status_code, 403)
        rejected = [
            json.loads(call[1]) for call in logged
            if json.loads(call[1])["event"] == "submission_rejected"
        ]
        self.assertEqual(len(rejected), 1)
        self.assertEqual(rejected[0]["payload"], body.decode())
        self.assertEqual(rejected[0]["reason"], "active_markup")

    def test_payload_logging_keeps_multiline_payload_on_one_json_line(self):
        client = gw.app.test_client()
        logged = []
        body = b"line1\nline2\r\nline3"
        with patch.object(gw.logger, "info", side_effect=lambda *_args: logged.append(_args)), \
             patch.object(gw.requests, "request", return_value=self.upstream_response()):
            client.get("/")
            self.assertEqual(client.post(
                "/submit", data=body, content_type="text/plain"
            ).status_code, 201)

        record = next(
            call[1] for call in logged
            if json.loads(call[1])["event"] == "submission_forwarded"
        )
        self.assertNotIn("\n", record)
        self.assertEqual(json.loads(record)["payload"], body.decode())

    def test_payload_log_limit_truncates_but_hashes_the_full_body(self):
        gw.PAYLOAD_LOG_LIMIT = 10
        client = gw.app.test_client()
        logged = []
        body = b"report=" + b"a" * 40
        with patch.object(gw.logger, "info", side_effect=lambda *_args: logged.append(_args)), \
             patch.object(gw.requests, "request", return_value=self.upstream_response()):
            client.get("/")
            self.assertEqual(client.post(
                "/submit", data=body, content_type="application/x-www-form-urlencoded"
            ).status_code, 201)

        event = next(
            json.loads(call[1]) for call in logged
            if json.loads(call[1])["event"] == "submission_forwarded"
        )
        self.assertEqual(event["payload"], body.decode()[:10])
        self.assertTrue(event["payload_truncated"])
        self.assertEqual(event["payload_bytes"], len(body))
        self.assertEqual(event["payload_sha256"], hashlib.sha256(body).hexdigest())

    def test_sliding_window_releases_slot_after_sixty_seconds(self):
        gw.USER_SUBMISSION_LIMIT = 1
        gw.IP_SUBMISSION_LIMIT = 1
        self.assertIsNone(gw.check_submission_rate("user", "192.0.2.1", now=100.0))
        limited = gw.check_submission_rate("user", "192.0.2.1", now=101.0)
        self.assertEqual(limited[0], "ip")
        self.assertIsNone(gw.check_submission_rate("user", "192.0.2.1", now=160.0))


if __name__ == "__main__":
    unittest.main()
