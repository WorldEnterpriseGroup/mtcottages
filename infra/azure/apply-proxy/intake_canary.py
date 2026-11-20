"""Hourly end-to-end intake canary (WorldEnterpriseGroup/mtcottages#84).

From July to November 2026 every guest inquiry failed and nothing paged: the
only synthetic check asserted that an empty POST got a 400, which the broken
intake also returned. This canary asserts on the outcome instead. Once an hour
the Function's own timer sends one declared-synthetic inquiry through the real
public path, the same one a guest's browser uses:

    https://stay.mtcottages.com/api/apply  (Front Door, this proxy)
      -> Logic App mtcottages-intake, Route_Canary branch
      -> Dynamics 365: create a "[canary]" lead with no sales owner, delete it
      -> 201 only when both the create and the delete succeeded

The proxy answers 200 only when the Logic App answered 2xx, so a 200 here is
the D365 outcome, not just liveness. Every attempt is stored (status and a
reason label only) in the monthly table ``mtccanary<YYYYMM>``. ``summarise``
turns the latest attempt into deep health's ``canary`` check, which fails
when the latest attempt failed or when no attempt succeeded for
``MAX_AGE_HOURS``. The in-cluster hourly blackbox probe of
``/api/health?deep=1`` (FocusApiary/monitoring-k8s ``intake-synthetic``,
``check=upstream-health``) turns that into ``IntakeHourlyCheckFailing``.

Never a real application:

- The request carries ``X-Intake-Canary`` with an hourly token derived from the
  host storage key (``hourly_token``). Only this Function app can mint it, it
  expires within two hours, and no new secret has to be provisioned.
- The proxy replaces every identity field with fixed synthetic values
  (``function_app.CANARY_LEAD_FIELDS``) and never counts it as a guest.
- An hourly canary queues no staff or guest notification, and a failed one is
  never queued for redelivery: it has no lead to keep.

A drill (``DRILL_QUEUE``) runs the same canary against a route that does not
exist, so the alert path can be proven on purpose (#84 acceptance) without
changing any setting by hand.
"""

import hashlib
import hmac
import json
import re
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

import analytics
import deep_health
import intake_outcomes

TABLE_PREFIX = "mtccanary"
MAX_AGE_HOURS = 2
REQUEST_TIMEOUT_SECONDS = 60
MAX_RESPONSE_BYTES = 4_096
CANARY_URL = "https://stay.mtcottages.com/api/apply"
CANARY_ORIGIN = "https://stay.mtcottages.com"
# A path with no function behind it: the drill's controlled failure.
DRILL_URL = "https://stay.mtcottages.com/api/apply-canary-drill"
USER_AGENT = "mtcottages-intake-canary"
DRILL_QUEUE = "intake-canary-drill"
DRILL_COMMANDS = {"drill": DRILL_URL, "run": CANARY_URL}
TOKEN_CONTEXT = b"mtcottages-intake-canary/v1/"
# The fixed address an hourly canary lead carries when CANARY_GUEST_EMAIL is
# not set. Reserved by RFC 2606, so nothing can ever be delivered to it.
FALLBACK_EMAIL = "intake-canary@example.invalid"
REASON_PATTERN = re.compile(r"[a-z0-9_:-]{1,60}")


class CanaryUnavailable(Exception):
    """The canary cannot mint its token (the host storage is not key-based)."""


def _storage_key(connection_string):
    account = deep_health._storage_account(connection_string, "table")
    if account is None:
        raise CanaryUnavailable("storage_not_key_based")
    return account[1]


def hourly_token(connection_string, moment):
    """The canary token for the UTC hour of ``moment``: HMAC-SHA256 of the hour, keyed by the host storage key."""
    message = TOKEN_CONTEXT + moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H").encode("ascii")
    return hmac.new(_storage_key(connection_string), message, hashlib.sha256).hexdigest()


def is_hourly_token(presented, connection_string, now=None):
    """True when ``presented`` is this hour's or the previous hour's token."""
    if not presented:
        return False
    now = now or datetime.now(timezone.utc)
    try:
        candidates = [hourly_token(connection_string, now - timedelta(hours=offset)) for offset in (0, 1)]
    except CanaryUnavailable:
        return False
    presented_bytes = presented.encode("utf-8")
    # Compare against both without short-circuiting, so timing says nothing.
    matches = [hmac.compare_digest(presented_bytes, candidate.encode("ascii")) for candidate in candidates]
    return any(matches)


def payload(submission_id, now):
    """The guest form's payload shape (the same fields intake-canary.sh sends).

    The proxy overwrites the identity fields anyway; these values only have to
    pass its validation.
    """
    return {
        "firstName": "Intake",
        "lastName": "Canary",
        "email": FALLBACK_EMAIL,
        "phone": "+1 304 555 0100",
        "stayType": "Something else",
        "preferredLocation": "Open to options",
        "moveInDate": (now + timedelta(days=30)).date().isoformat(),
        "duration": "Flexible / not sure",
        "occupants": "1",
        "message": "Automated intake check.",
        "termsAccepted": "yes",
        "website": "",
        "submissionId": submission_id,
    }


def _reason(value):
    value = str(value or "").lower()
    return value if REASON_PATTERN.fullmatch(value) else "other"


def send(connection_string, url=CANARY_URL, now=None, opener=None):
    """POST one canary. Returns (ok, status, reason, submission_id). Never raises for an HTTP outcome.

    ``ok`` only for HTTP 200 with ``success: true``: the Logic App created and
    deleted the canary lead. A 202 means the proxy could not deliver it.
    """
    now = now or datetime.now(timezone.utc)
    opener = opener or urllib.request.urlopen
    submission_id = str(uuid.uuid4())
    try:
        token = hourly_token(connection_string, now)
    except CanaryUnavailable as error:
        return False, 0, str(error), submission_id
    request = urllib.request.Request(
        url,
        data=json.dumps(payload(submission_id, now)).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Origin": CANARY_ORIGIN,
            "User-Agent": USER_AGENT,
            "X-Intake-Canary": token,
        },
        method="POST",
    )
    try:
        with opener(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            status, body = response.status, response.read(MAX_RESPONSE_BYTES)
    except urllib.error.HTTPError as error:
        status = error.code
        try:
            body = error.read(MAX_RESPONSE_BYTES)
        except OSError:
            body = b""
        finally:
            error.close()
    except TimeoutError:
        return False, 0, "timeout", submission_id
    except urllib.error.URLError as error:
        reason = "timeout" if isinstance(error.reason, TimeoutError) else "unreachable"
        return False, 0, reason, submission_id
    except OSError as error:
        return False, 0, _reason(f"unreachable_{type(error).__name__}"), submission_id
    try:
        answer = json.loads(body.decode("utf-8")) if body else {}
    except (UnicodeDecodeError, json.JSONDecodeError):
        answer = {}
    answer = answer if isinstance(answer, dict) else {}
    if status == 200 and answer.get("success") is True:
        return True, status, "delivered", submission_id
    if status == 202:
        return False, status, "queued", submission_id
    detail = answer.get("reason") or answer.get("stage") or ""
    return False, status, _reason(f"http_{status}{':' + str(detail) if detail else ''}"), submission_id


def record(connection_string, ok, status, reason, drill=False, now=None):
    """Store one attempt. Raises analytics.StorageError."""
    intake_outcomes.insert(connection_string, TABLE_PREFIX, {
        "ok": bool(ok),
        "status": int(status),
        "reason": _reason(reason),
        "drill": bool(drill),
    }, now)


def summarise(connection_string, now=None):
    """(healthy, details) for deep health's ``canary`` check.

    - ``ok``: the latest attempt succeeded within MAX_AGE_HOURS.
    - ``failed``: the latest attempt failed (a drill fails like a real one).
    - ``missing``: no attempt at all within MAX_AGE_HOURS (the timer stopped,
      the host is down, or it was never deployed).
    A storage problem reports ``unknown_<reason>`` and stays healthy, like the
    queue checks: deep health must not page on its own plumbing.
    """
    now = now or datetime.now(timezone.utc)
    since = now - timedelta(hours=MAX_AGE_HOURS)
    try:
        account = analytics._account(connection_string)
        rows = intake_outcomes.rows_since(
            account, since, TABLE_PREFIX, "PartitionKey,RowKey,ok,status,reason,drill", now=now,
        )
    except analytics.StorageError as error:
        return True, {"state": f"unknown_{error.reason}", "max_age_hours": MAX_AGE_HOURS}
    if not rows:
        return False, {"state": "missing", "max_age_hours": MAX_AGE_HOURS}
    latest = max(rows, key=lambda row: (str(row.get("PartitionKey", "")), str(row.get("RowKey", ""))))
    clock = str(latest.get("RowKey", ""))
    last_at = f"{latest.get('PartitionKey', '')}T{clock[0:2]}:{clock[2:4]}:{clock[4:6]}Z"
    details = {
        "state": "ok" if latest.get("ok") is True else "failed",
        "max_age_hours": MAX_AGE_HOURS,
        "last_at": last_at,
        "last_status": int(latest.get("status", 0) or 0),
        "last_reason": _reason(latest.get("reason")),
        "attempts": len(rows),
    }
    if latest.get("drill") is True:
        details["drill"] = True
    return details["state"] == "ok", details


def purge(connection_string, today=None):
    return intake_outcomes.purge(connection_string, today, TABLE_PREFIX)


def drill_target(body):
    """The URL a drill-queue message asks for: ``drill`` (a missing route) or ``run`` (the real one)."""
    command = body.decode("utf-8", errors="replace").strip().lower() if isinstance(body, bytes) else str(body).strip().lower()
    if command not in DRILL_COMMANDS:
        raise ValueError(f"unknown canary drill command; use one of {', '.join(sorted(DRILL_COMMANDS))}")
    return command, DRILL_COMMANDS[command]
