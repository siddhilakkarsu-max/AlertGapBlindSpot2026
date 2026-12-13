"""Run once per minute against the shared private database (python -m notifications.poll)."""
from datetime import datetime
import json
import os
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

from . import service

NWS = "https://api.weather.gov"
TAGS = {"english":"en", "spanish":"es", "french":"fr", "ilocano":"ilo", "arabic":"ar",
        "chinese (simplified)":"zh-hans", "chinese (traditional)":"zh-hant", "german":"de",
        "haitian creole":"ht", "hawaiian":"haw", "hindi":"hi", "hmong":"hmn", "italian":"it",
        "japanese":"ja", "korean":"ko", "marshallese":"mh", "navajo":"nv", "portuguese":"pt",
        "russian":"ru", "samoan":"sm", "somali":"so", "tagalog":"tl", "vietnamese":"vi"}


def read(url, accept):
    req = Request(url, headers={"User-Agent": os.environ["NWS_USER_AGENT"], "Accept": accept})
    with urlopen(req, timeout=15) as response:
        body = response.read(16 * 1024 * 1024 + 1)
    if len(body) > 16 * 1024 * 1024:
        raise ValueError("NWS response exceeded limit")
    return body


def snapshot():
    url = NWS + "/alerts/active?status=actual&region_type=land"
    seen, records = set(), []
    while url:
        target = urlsplit(url)
        if target.scheme != "https" or target.netloc != "api.weather.gov" or target.path not in ("/alerts", "/alerts/active") or url in seen:
            raise ValueError("Invalid NWS next page")
        seen.add(url)
        page = json.loads(read(url, "application/geo+json"))
        if not isinstance(page.get("features"), list):
            raise ValueError("Incomplete NWS response")
        records.extend(feature["properties"] for feature in page["features"])
        url = (page.get("pagination") or {}).get("next")
    return records


def timestamp(value):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.timestamp() if parsed.tzinfo else None
    except (ValueError, AttributeError):
        return None


def identifier(value):
    key = (value or "").removeprefix(NWS + "/alerts/")
    return key if re.fullmatch(r"urn:[a-z0-9:._-]+", key, re.I) else ""


def by_county(records, now):
    actual = [a for a in records if isinstance(a, dict) and a.get("status") == "Actual"]
    replaced = {identifier(r.get("identifier") or r.get("@id")) for a in actual
                if a.get("messageType") in ("Update", "Cancel") for r in (a.get("references") or []) if isinstance(r, dict)}
    result = {}
    for a in actual:
        key = identifier(a.get("id") or a.get("@id"))
        expiry = timestamp(a.get("expires"))
        ends = timestamp(a.get("ends"))
        if not key or key in replaced or not expiry or a.get("messageType") not in ("Alert", "Update"):
            continue
        until = min(expiry, ends) if ends else expiry
        if until <= now:
            continue
        for code in (a.get("geocode") or {}).get("SAME", []):
            if isinstance(code, str) and re.fullmatch(r"\d{6}", code) and code[1:] in service.COUNTIES:
                result.setdefault(code[1:], {})[key] = (a, until)
    return result


def language_matches(source, target):
    # Never infer a Chinese script or regional variant from the preferred name.
    source = source.lower()
    return bool(target and (source == target or ("-" not in target and source.split("-")[0] == target)))


def agency_versions(key):
    try:
        root = ET.fromstring(read(NWS + "/alerts/" + key, "application/cap+xml"))
        if root.tag.split("}")[-1] != "alert" or root.findtext("{*}identifier") != key:
            return []
        return [{field: (info.findtext("{*}" + field) or "").strip()
                 for field in ("language", "event", "headline", "description", "instruction")}
                for info in root.findall("{*}info")]
    except (OSError, ValueError, ET.ParseError):
        return []


def message(sub, key, record, versions):
    preferred = sub["lang"].lower()
    target = TAGS.get(preferred, preferred if re.fullmatch(r"[a-z]{2,3}(-[a-z0-9]{2,8})*", preferred) else "")
    source = record.get("language") or "en-US"
    wording, label = record, "NWS original (" + source + ")"
    if not language_matches(source, target) and target:
        if key not in versions:
            versions[key] = agency_versions(key)
        matches = [info for info in versions[key] if language_matches(info["language"], target)]
        if len(matches) == 1 and matches[0]["event"] and (matches[0]["description"] or matches[0]["instruction"]) and (
                not record.get("instruction") or matches[0]["instruction"]):
            wording, label = matches[0], "NWS (" + matches[0]["language"] + ")"
    county = service.COUNTIES[sub["county"]]
    # Email includes the agency instructions. SMS links to the full county result.
    title = wording.get("event") or record.get("event") or "Weather alert"
    site = os.environ["ALERTGAP_SITE_URL"].rstrip("/") + "/alerts.html?" + urlencode({"county": sub["county"]})
    stop = os.environ["ALERTGAP_API_URL"].rstrip("/") + "/stop?key=" + service.stop_key(sub["id"])
    subject = f"AlertGap · {county} · {title}"
    if sub["channel"] == "sms":
        body = f"{label}: {title}\n{county}\n{site}\nStop: {stop}"
    else:
        body = "\n\n".join(filter(None, [label, title, county, wording.get("headline"), wording.get("instruction"),
                wording.get("description"), NWS + "/alerts/" + key, site, "Stop these alerts: " + stop]))
    return subject, body


def dispatch(records, now=time.time):
    available = service.configured()
    started = now()
    indexed = by_county(records, started)
    versions = {}
    with service.database() as db:
        db.execute("DELETE FROM deliveries WHERE expires < ?", (now() - 86400,))
        subscriptions = db.execute("SELECT * FROM subscriptions").fetchall()
    for sub in subscriptions:
        if not available[sub["channel"]]:
            continue
        for key, (record, expiry) in indexed.get(sub["county"], {}).items():
            if now() - started >= 180:
                return  # The next poll uses a fresh snapshot with any cancellations.
            if expiry <= now():
                continue
            with service.database() as db:
                if db.execute("SELECT 1 FROM deliveries WHERE sub=? AND alert=?", (sub["id"], key)).fetchone():
                    continue
            subject, body = message(sub, key, record, versions)
            # Atomically claim only a still-current subscription. Parallel workers cannot double-send.
            with service.database() as db:
                claimed = db.execute("""INSERT OR IGNORE INTO deliveries(sub,alert,expires,status)
                    SELECT id,?,?,'submitting' FROM subscriptions WHERE id=? AND lang=?""",
                    (key, expiry, sub["id"], sub["lang"])).rowcount
            if not claimed or expiry <= now():
                continue
            try:
                service.send(sub["channel"], sub["contact"], subject, body)
                status = "accepted"
            except HTTPError as err:
                # A rate-limited request was rejected and can be retried on the next poll.
                if err.code == 429:
                    with service.database() as db:
                        db.execute("DELETE FROM deliveries WHERE sub=? AND alert=?", (sub["id"], key))
                    continue
                status = "uncertain" if err.code >= 500 else "rejected"
            except OSError:
                # A timeout can occur after the provider accepted the message.
                status = "uncertain"
            with service.database() as db:
                db.execute("UPDATE deliveries SET status=? WHERE sub=? AND alert=?", (status, sub["id"], key))


def run():
    if not service.ready_settings() or not os.getenv("NWS_USER_AGENT"):
        raise SystemExit("Configure the notification service and NWS_USER_AGENT first.")
    records = snapshot()
    dispatch(records)
    with service.database() as db:
        db.execute("DELETE FROM challenges WHERE expires<=?", (time.time(),))
        db.execute("DELETE FROM limits WHERE start<=?", (time.time() - 86400,))
        db.execute("INSERT OR REPLACE INTO health VALUES(1,?)", (time.time(),))


if __name__ == "__main__":
    run()
