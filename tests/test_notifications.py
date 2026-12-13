import io
import json
import os
from pathlib import Path
import re
import tempfile
import time
import unittest
from urllib.error import HTTPError
from unittest.mock import patch

from notifications import poll, service


class Notifications(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        env = patch.dict(os.environ, {
            "ALERTGAP_SITE_URL":"https://pages.example.invalid/project", "ALERTGAP_API_URL":"https://api.example.invalid",
            "ALERTGAP_SECRET":"x" * 50, "ALERTGAP_DB":str(Path(directory.name) / "contacts.sqlite"),
            "SENDGRID_API_KEY":"test", "ALERTGAP_FROM_EMAIL":"sender@example.invalid",
            "TWILIO_ACCOUNT_SID":"test", "TWILIO_AUTH_TOKEN":"test", "TWILIO_MESSAGING_SERVICE_SID":"test"
        }, clear=True)
        env.start()
        self.addCleanup(env.stop)
        sender = patch.object(service, "send")
        self.sender = sender.start()
        self.addCleanup(sender.stop)
        self.caps = patch.object(poll, "agency_versions", return_value=[]).start()
        self.addCleanup(patch.stopall)
        with service.database() as db:
            db.execute("INSERT INTO health VALUES(1,?)", (time.time(),))

    def request(self, path, data=None, origin="https://pages.example.invalid"):
        raw = json.dumps(data).encode() if data else b""
        headers = []
        env = {"PATH_INFO":path, "HTTP_ORIGIN":origin, "CONTENT_TYPE":"application/json",
               "REQUEST_METHOD":"POST" if data else "GET", "REMOTE_ADDR":"127.0.0.1",
               "CONTENT_LENGTH":str(len(raw)), "wsgi.input":io.BytesIO(raw)}
        res = service.application(env, lambda status, info: headers.append((int(status[:3]), info)))
        return headers[0][0], json.loads(b"".join(res))

    def subscribe(self, channel="email", destination="resident@example.invalid", county="15009", lang="Ilocano"):
        status, data = self.request("/request", {"county":county,"channel":channel,"contact":destination,"language":lang})
        self.assertEqual(status, 200)
        message = self.sender.call_args.args[-1]
        code = re.search(r"code (\d{6}) ", message)[1]
        check = {"challenge":data["challenge"], "contact":destination, "code":code}
        status, saved = self.request("/confirm", check)
        self.assertEqual(status, 200)
        self.assertTrue(saved["active"])
        self.assertEqual(self.request("/confirm", check)[0], 400)
        return saved["stopKey"]

    def test_one_channel_and_stale_poll(self):
        del os.environ["TWILIO_AUTH_TOKEN"]
        self.assertEqual(self.request("/status")[1]["channels"], {"sms":False,"email":True})
        with service.database() as db:
            db.execute("UPDATE health SET checked=0")
        self.assertEqual(self.request("/status")[1]["channels"], {"sms":False,"email":False})
        data = {"channel":"email", "county":"15009","language":"English","contact":"somebody@example.invalid"}
        self.assertEqual(self.request("/request", data)[0], 503)
        self.assertEqual(self.request("/request", data, origin="https://other.example.invalid")[0], 403)
        self.sender.assert_not_called()

    def test_verification_limits_scope_and_removal(self):
        data = {"channel":"email","county":"15009","language":"Spanish","contact":"one@example.invalid"}
        status, res = self.request("/request", data)
        self.assertEqual(status, 200)
        self.assertEqual(self.request("/request", data)[0], 429)
        original_code = re.search(r"code (\d{6}) ", self.sender.call_args.args[-1])[1]
        with service.database() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM subscriptions").fetchone()[0], 0)
            self.assertNotIn(data["contact"], str(tuple(db.execute("SELECT * FROM challenges").fetchone())))
        other = {"contact":"other@example.invalid","challenge":res["challenge"],"code":original_code}
        for _ in range(5):
            self.assertEqual(self.request("/confirm", other)[0], 400)
        self.assertEqual(self.request("/confirm", {**other,"contact":data["contact"]})[0], 400)
        stop_key = self.subscribe("sms", "+1 (202) 555-0123")
        with service.database() as db:
            self.assertEqual(db.execute("SELECT contact FROM subscriptions").fetchone()[0], "+12025550123")
        service.stop(stop_key)
        with service.database() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM subscriptions").fetchone()[0], 0)

    def test_delivery_county_language_expiry_retries(self):
        self.subscribe()
        self.subscribe("sms", "+12025550124", "06085", "French")
        self.sender.reset_mock()
        self.caps.return_value = [{"language":"ilo","event":"Localized event","headline":"",
                                   "description":"Localized NWS description","instruction":"Agency instruction"}]
        ts = 1800000000
        record = {"id":"urn:test:original","status":"Actual","messageType":"Alert","event":"Flood Warning","language":"en-US",
                  "expires":"2030-01-01T00:00:00Z","geocode":{"SAME":["015009"]},"instruction":"Original instruction"}
        update = {**record,"id":"urn:test:updated","messageType":"Update","references":[{"identifier":record["id"]}]}
        records = [record, update, {**record,"status":"Test","id":"urn:test:demo"},
                   {**record,"id":"urn:test:expired","expires":"2020-01-01T00:00:00Z"}]
        poll.dispatch(records, now=lambda:ts)
        poll.dispatch(records, now=lambda:ts)
        self.sender.assert_called_once()
        self.assertIn("NWS (ilo)", self.sender.call_args.args[-1])
        self.assertIn("Agency instruction", self.sender.call_args.args[-1])
        self.assertEqual(self.sender.call_args.args[:2], ("email","resident@example.invalid"))
        self.sender.reset_mock()
        next_sms = {**record, "id":"urn:test:sms", "geocode":{"SAME":["006085"]}}
        self.sender.side_effect = HTTPError("test", 429, "rate", {}, None)
        poll.dispatch([next_sms], now=lambda:ts)
        self.sender.side_effect = None
        poll.dispatch([next_sms], now=lambda:ts)
        self.assertEqual(self.sender.call_count, 2)
        self.assertEqual(self.sender.call_args.args[:2], ("sms","+12025550124"))
        self.assertIn("NWS original (en-US)", self.sender.call_args.args[-1])
        self.assertIn("county=06085", self.sender.call_args.args[-1])
        self.sender.side_effect = TimeoutError()
        self.sender.reset_mock()
        ambiguous = {**record, "id":"urn:test:timeout", "geocode":{"SAME":["006085","015009"]}}
        poll.dispatch([ambiguous], now=lambda:ts)
        poll.dispatch([ambiguous], now=lambda:ts)
        self.assertEqual(self.sender.call_count, 2)
        self.sender.reset_mock()
        cancelled = {**next_sms,"id":"urn:test:cancelled"}
        poll.dispatch([cancelled,{**cancelled,"messageType":"Cancel","id":"urn:test:cancel",
                                  "references":[{"identifier":cancelled["id"]}]}], now=lambda:ts)
        self.sender.assert_not_called()


if __name__ == "__main__":
    unittest.main()
