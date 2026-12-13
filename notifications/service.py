"""WSGI signup service for resident-requested county notifications (Python 3.10+)."""
import base64
from contextlib import contextmanager
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
COUNTIES = json.loads((ROOT / "data/county-names.json").read_text(encoding="utf-8"))
SCHEMA = """
CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY, contact_hash TEXT NOT NULL, code_hash TEXT NOT NULL,
  channel TEXT NOT NULL, county TEXT NOT NULL, lang TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS limits (bucket TEXT PRIMARY KEY, start INTEGER, hits INTEGER);
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY, channel TEXT NOT NULL, contact TEXT NOT NULL, county TEXT NOT NULL, lang TEXT NOT NULL,
  UNIQUE(channel, contact, county)
);
CREATE TABLE IF NOT EXISTS deliveries (
  sub TEXT REFERENCES subscriptions(id) ON DELETE CASCADE, alert TEXT, expires INTEGER, status TEXT,
  PRIMARY KEY(sub,alert)
);
CREATE TABLE IF NOT EXISTS health (id INTEGER PRIMARY KEY, checked INTEGER);
"""


class Problem(Exception):
    def __init__(self, status):
        self.status = status


@contextmanager
def database():
    path = Path(os.environ["ALERTGAP_DB"]).expanduser().resolve()
    if path.is_relative_to(ROOT):
        raise ValueError("Keep ALERTGAP_DB outside the public site directory")
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript(SCHEMA)
        with db:
            yield db
    finally:
        db.close()


def digest(value):
    return hmac.new(os.environ["ALERTGAP_SECRET"].encode(), value.encode(), hashlib.sha256).hexdigest()


def configured():
    return {
        "email": all(os.getenv(key) for key in ("SENDGRID_API_KEY", "ALERTGAP_FROM_EMAIL")),
        "sms": all(os.getenv(key) for key in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_MESSAGING_SERVICE_SID"))
    }


def service_status():
    result = configured()
    if not ready_settings():
        return {"channels": {key: False for key in result}, "feed": "unconfigured"}
    with database() as db:
        last = db.execute("SELECT checked FROM health WHERE id=1").fetchone()
    fresh = bool(last and time.time() - last["checked"] < 600)
    return {"channels": {key: bool(enabled and fresh) for key, enabled in result.items()},
            "feed": "ready" if fresh else "stale"}


def ready_settings():
    urls = [urlsplit(os.getenv(key, "")) for key in ("ALERTGAP_SITE_URL", "ALERTGAP_API_URL")]
    return bool(os.getenv("ALERTGAP_DB") and len(os.getenv("ALERTGAP_SECRET", "")) >= 32
                and all(url.hostname and (url.scheme == "https" or
                    (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1"))) for url in urls))


def clean_contact(channel, contact):
    if not isinstance(contact, str):
        raise Problem(400)
    value = contact.strip()
    if channel == "email" and len(value) <= 254 and value.isprintable() and re.fullmatch(r"[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+", value):
        return value.lower()
    if channel == "sms":
        value = re.sub(r"[ ()-]", "", value)
        if re.fullmatch(r"\+[1-9]\d{7,14}", value):
            return value
    raise Problem(400)


def send(channel, to, subject, body):
    if channel == "email":
        data = {"personalizations": [{"to": [{"email": to}]}], "from": {"email": os.environ["ALERTGAP_FROM_EMAIL"]},
                "subject": subject, "content": [{"type": "text/plain", "value": body}]}
        request = Request("https://api.sendgrid.com/v3/mail/send", json.dumps(data).encode(),
                          {"Authorization": "Bearer " + os.environ["SENDGRID_API_KEY"], "Content-Type": "application/json"})
    else:
        sid = os.environ["TWILIO_ACCOUNT_SID"]
        auth = base64.b64encode((sid + ":" + os.environ["TWILIO_AUTH_TOKEN"]).encode()).decode()
        data = urlencode({"To": to, "MessagingServiceSid": os.environ["TWILIO_MESSAGING_SERVICE_SID"], "Body": body})
        request = Request("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Messages.json", data.encode(),
                          {"Authorization": "Basic " + auth, "Content-Type": "application/x-www-form-urlencoded"})
    with urlopen(request, timeout=12) as response:
        if response.status not in (200, 201, 202):
            raise OSError("Provider unavailable")


def within_limit(db, key, limit, window, now):
    row = db.execute("SELECT start,hits FROM limits WHERE bucket=?", (key,)).fetchone()
    if row and row["start"] + window > now:
        if row["hits"] >= limit:
            raise Problem(429)
        db.execute("UPDATE limits SET hits=hits+1 WHERE bucket=?", (key,))
    else:
        db.execute("INSERT OR REPLACE INTO limits VALUES (?,?,1)", (key, now))


def request_code(data, remote):
    county, channel, lang = data.get("county"), data.get("channel"), data.get("language")
    if not isinstance(county, str) or county not in COUNTIES or channel not in ("email", "sms"):
        raise Problem(400)
    if not isinstance(lang, str) or not lang.strip() or len(lang) > 100 or not lang.isprintable():
        raise Problem(400)
    contact = clean_contact(channel, data.get("contact"))
    if not service_status()["channels"][channel]:
        raise Problem(503)
    now, handle = int(time.time()), secrets.token_urlsafe(24)
    code = f"{secrets.randbelow(1000000):06d}"
    recipient = digest(channel + ":" + contact)
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("DELETE FROM challenges WHERE expires<=?", (now,))
        db.execute("DELETE FROM limits WHERE start<=?", (now - 86400,))
        within_limit(db, "cooldown:" + recipient, 1, 60, now)
        within_limit(db, "recipient:" + recipient, 5, 3600, now)
        within_limit(db, "ip:" + digest(remote), 20, 3600, now)
        within_limit(db, "global", int(os.getenv("ALERTGAP_DAILY_CODES", "300")), 86400, now)
        db.execute("INSERT INTO challenges(id,contact_hash,code_hash,channel,county,lang,expires) VALUES(?,?,?,?,?,?,?)",
                   (handle, recipient, digest(handle + code), channel, county, lang.strip(), now + 600))
    try:
        send(channel, contact, "Your AlertGap code",
             f"AlertGap code {code} for weather alerts in {COUNTIES[county]}. Enter it on AlertGap within 10 minutes. If you did not request this, ignore it.")
    except OSError:
        with database() as db:
            db.execute("DELETE FROM challenges WHERE id=?", (handle,))
        raise Problem(503)
    return {"challenge": handle}


def confirm(data):
    handle, code = data.get("challenge"), data.get("code")
    if not isinstance(handle, str) or len(handle) != 32 or not isinstance(code, str) or not re.fullmatch(r"[0-9]{6}", code):
        raise Problem(400)
    sub_id = None
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM challenges WHERE id=?", (handle,)).fetchone()
        if row and row["expires"] > time.time() and row["tries"] < 5:
            channel = row["channel"]
            contact = clean_contact(channel, data.get("contact"))
            db.execute("UPDATE challenges SET tries=tries+1 WHERE id=?", (handle,))
            if (hmac.compare_digest(row["code_hash"], digest(handle + code)) and
                    hmac.compare_digest(row["contact_hash"], digest(channel + ":" + contact))):
                db.execute("""INSERT INTO subscriptions VALUES(?,?,?,?,?)
                              ON CONFLICT(channel,contact,county) DO UPDATE SET lang=excluded.lang""",
                           (secrets.token_urlsafe(18), channel, contact, row["county"], row["lang"]))
                sub_id = db.execute("SELECT id FROM subscriptions WHERE channel=? AND contact=? AND county=?",
                                    (channel, contact, row["county"])).fetchone()["id"]
                db.execute("DELETE FROM challenges WHERE id=?", (handle,))
    if not sub_id:
        raise Problem(400)
    return {"active": True, "stopKey": stop_key(sub_id)}


def stop_key(sub_id):
    return sub_id + "." + digest("stop:" + sub_id)


def stop(token):
    if not isinstance(token, str) or not re.fullmatch(r"[\w-]{24}\.[a-f0-9]{64}", token):
        raise Problem(400)
    sub_id = token.split(".")[0]
    if not hmac.compare_digest(token, stop_key(sub_id)):
        raise Problem(400)
    with database() as db:
        db.execute("DELETE FROM subscriptions WHERE id=?", (sub_id,))


def request_body(environ):
    try:
        length = int(environ.get("CONTENT_LENGTH", ""))
    except ValueError:
        raise Problem(400)
    if not 0 < length <= 4096:
        raise Problem(400)
    return environ["wsgi.input"].read(length)


def application(env, start_response):
    site = urlsplit(os.getenv("ALERTGAP_SITE_URL", ""))
    origin = site.scheme + "://" + site.netloc
    headers = [("Cache-Control", "no-store"), ("Referrer-Policy", "no-referrer"), ("Vary", "Origin"),
               ("X-Content-Type-Options", "nosniff")]
    if env.get("HTTP_ORIGIN") == origin:
        headers.append(("Access-Control-Allow-Origin", origin))
    status, mime, result = 200, "application/json", {}
    try:
        path, method = env.get("PATH_INFO", "").rstrip("/"), env.get("REQUEST_METHOD")
        if method == "OPTIONS":
            if env.get("HTTP_ORIGIN") != origin:
                raise Problem(403)
            headers += [("Access-Control-Allow-Methods", "GET, POST, OPTIONS"), ("Access-Control-Allow-Headers", "Content-Type")]
        elif method == "GET" and path == "/status":
            result = service_status()
        elif path == "/stop" and method in ("GET", "POST"):
            mime = "text/html; charset=utf-8"
            if method == "GET":
                token = parse_qs(env.get("QUERY_STRING", "")).get("key", [""])[0]
                if not re.fullmatch(r"[\w-]{24}\.[a-f0-9]{64}", token):
                    raise Problem(400)
                # Opening a link (including an email scanner) never changes a subscription.
                result = '<form method="post" action="stop"><input type="hidden" name="key" value="' + token + '"><button>Stop alerts for this county and contact</button></form>'
            else:
                stop(parse_qs(request_body(env).decode()).get("key", [""])[0])
                result = "<p>Alerts for this county and contact have stopped.</p>"
            result = '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AlertGap notifications</title><main><h1>AlertGap notifications</h1>' + result + "</main></html>"
        elif method == "POST" and path in ("/request", "/confirm"):
            if env.get("HTTP_ORIGIN") != origin or env.get("CONTENT_TYPE", "").split(";")[0] != "application/json":
                raise Problem(403)
            if not ready_settings():
                raise Problem(503)
            data = json.loads(request_body(env))
            if not isinstance(data, dict):
                raise Problem(400)
            result = request_code(data, env.get("REMOTE_ADDR", "")) if path == "/request" else confirm(data)
        else:
            raise Problem(404)
    except Problem as err:
        status = err.status
    except (UnicodeError, json.JSONDecodeError):
        status = 400
    except (OSError, KeyError, sqlite3.Error, ValueError):
        status = 503
    if status != 200:
        result, mime = {}, "application/json"
    body = (json.dumps(result) if mime == "application/json" else result).encode()
    from http import HTTPStatus
    start_response(f"{status} {HTTPStatus(status).phrase}", headers + [("Content-Type", mime), ("Content-Length", str(len(body)))])
    return [body]


if __name__ == "__main__":
    from wsgiref.simple_server import make_server, WSGIRequestHandler
    class QuietHandler(WSGIRequestHandler):
        def log_request(self, *args):
            pass  # An unsubscribe link contains a private token.
    with make_server("127.0.0.1", int(os.getenv("PORT", "8787")), application, handler_class=QuietHandler) as server:
        server.serve_forever()
