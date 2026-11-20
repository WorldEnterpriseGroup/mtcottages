"""The hourly end-to-end canary (#84): its token, what it sends, what it stores, and deep health's verdict."""

import importlib.util
import io
import json
import urllib.error
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from test_function_app import (
    CallbackResponse,
    QueueMessage,
    QueueOut,
    _apply,
    _form_request,
    _health,
    _request_from,
    function_app,
)
from test_intake_outcomes import CONNECTION, NOW

intake_canary = function_app.intake_canary
analytics = function_app.analytics


class Opener:
    """Stands in for urllib.request.urlopen in intake_canary.send."""

    def __init__(self, answer):
        self.answer = answer
        self.requests = []

    def __call__(self, request, timeout):
        self.requests.append(request)
        result = self.answer()
        if isinstance(result, BaseException):
            raise result
        return result


def _http_error(status, body=b""):
    return urllib.error.HTTPError(intake_canary.CANARY_URL, status, "error", {}, io.BytesIO(body))


# --- token -------------------------------------------------------------------

def test_the_hourly_token_is_accepted_for_this_hour_and_the_last_only():
    token = intake_canary.hourly_token(CONNECTION, NOW)
    assert len(token) == 64
    assert intake_canary.is_hourly_token(token, CONNECTION, NOW)
    assert intake_canary.is_hourly_token(token, CONNECTION, NOW + timedelta(minutes=59))
    assert not intake_canary.is_hourly_token(token, CONNECTION, NOW + timedelta(hours=2))
    assert not intake_canary.is_hourly_token(token, CONNECTION, NOW - timedelta(hours=1))


def test_the_token_depends_on_the_storage_key():
    other = CONNECTION.replace("AccountKey=a2V5", "AccountKey=b2V5")
    assert intake_canary.hourly_token(CONNECTION, NOW) != intake_canary.hourly_token(other, NOW)
    assert not intake_canary.is_hourly_token(intake_canary.hourly_token(other, NOW), CONNECTION, NOW)


@pytest.mark.parametrize("presented", ["", "x" * 64])
def test_anything_else_is_not_a_token(presented):
    assert not intake_canary.is_hourly_token(presented, CONNECTION, NOW)


def test_no_token_without_key_based_storage():
    assert not intake_canary.is_hourly_token("x" * 64, "UseDevelopmentStorage=true", NOW)
    ok, status, reason, _id = intake_canary.send("", opener=Opener(lambda: AssertionError("no request")))
    assert (ok, status, reason) == (False, 0, "storage_not_key_based")


# --- send ----------------------------------------------------------------------

def test_send_posts_the_guest_payload_shape_to_the_public_endpoint():
    opener = Opener(lambda: CallbackResponse(200, b'{"success": true}'))
    ok, status, reason, submission_id = intake_canary.send(CONNECTION, now=NOW, opener=opener)
    assert (ok, status, reason) == (True, 200, "delivered")
    request, = opener.requests
    assert request.full_url == "https://stay.mtcottages.com/api/apply"
    assert request.get_method() == "POST"
    headers = {name.lower(): value for name, value in request.header_items()}
    assert headers["origin"] == "https://stay.mtcottages.com"
    assert headers["user-agent"] == "mtcottages-intake-canary"
    assert headers["x-intake-canary"] == intake_canary.hourly_token(CONNECTION, NOW)
    body = json.loads(request.data)
    assert body["submissionId"] == submission_id
    for field in function_app.REQUIRED_FIELDS:
        assert body[field], field
    assert set(body) <= function_app.ALLOWED_FIELDS
    assert body["email"].endswith(".invalid")


@pytest.mark.parametrize(("answer", "reason"), [
    (lambda: CallbackResponse(202, b'{"success": true}'), "queued"),
    (lambda: CallbackResponse(200, b'{"success": false}'), "http_200"),
    (lambda: _http_error(502, b'{"success": false, "stage": "intake", "reason": "http-500"}'), "http_502:http-500"),
    (lambda: _http_error(400, b'{"success": false, "stage": "verification"}'), "http_400:verification"),
    (lambda: _http_error(404, b"Not found"), "http_404"),
    (lambda: TimeoutError("slow"), "timeout"),
    (lambda: urllib.error.URLError(OSError("dns")), "unreachable"),
])
def test_anything_but_a_delivered_200_fails(answer, reason):
    ok, _status, got, _id = intake_canary.send(CONNECTION, now=NOW, opener=Opener(answer))
    assert not ok and got == reason


# --- record and summarise ------------------------------------------------------

def test_a_row_keeps_the_outcome_only(tables):
    intake_canary.record(CONNECTION, False, 502, "http_502:http-500; DROP", now=NOW)
    (name, rows), = tables.tables.items()
    assert name == "mtccanary202611"
    row, = rows
    assert set(row) == {"PartitionKey", "RowKey", "ok", "status", "reason", "drill"}
    assert (row["ok"], row["status"], row["reason"], row["drill"]) == (False, 502, "other", False)


def test_a_recent_pass_is_healthy(tables):
    intake_canary.record(CONNECTION, True, 200, "delivered", now=NOW - timedelta(minutes=43))
    healthy, details = intake_canary.summarise(CONNECTION, now=NOW)
    assert healthy
    assert details == {
        "state": "ok", "max_age_hours": 2, "last_at": "2026-11-20T11:17:00Z",
        "last_status": 200, "last_reason": "delivered", "attempts": 1,
    }


def test_the_latest_failure_pages_even_after_earlier_passes(tables):
    intake_canary.record(CONNECTION, True, 200, "delivered", now=NOW - timedelta(minutes=100))
    intake_canary.record(CONNECTION, False, 502, "http_502:http-404", now=NOW - timedelta(minutes=40))
    healthy, details = intake_canary.summarise(CONNECTION, now=NOW)
    assert not healthy
    assert (details["state"], details["last_status"], details["last_reason"]) == ("failed", 502, "http_502:http-404")


def test_a_pass_after_a_failure_is_green_again(tables):
    intake_canary.record(CONNECTION, False, 404, "http_404", drill=True, now=NOW - timedelta(minutes=50))
    intake_canary.record(CONNECTION, True, 200, "delivered", now=NOW - timedelta(minutes=10))
    healthy, details = intake_canary.summarise(CONNECTION, now=NOW)
    assert healthy and "drill" not in details


def test_a_drill_failure_pages_like_a_real_one_and_says_so(tables):
    intake_canary.record(CONNECTION, False, 404, "http_404", drill=True, now=NOW - timedelta(minutes=5))
    healthy, details = intake_canary.summarise(CONNECTION, now=NOW)
    assert not healthy and details["state"] == "failed" and details["drill"] is True


def test_no_canary_for_two_hours_is_missing(tables):
    intake_canary.record(CONNECTION, True, 200, "delivered", now=NOW - timedelta(hours=2, minutes=1))
    assert intake_canary.summarise(CONNECTION, now=NOW) == (False, {"state": "missing", "max_age_hours": 2})


def test_never_run_is_missing(tables):
    assert intake_canary.summarise(CONNECTION, now=NOW) == (False, {"state": "missing", "max_age_hours": 2})


def test_a_storage_problem_is_reported_but_never_pages(tables):
    tables.tables["mtccanary202611"] = []
    tables.fail = 403
    assert intake_canary.summarise(CONNECTION, now=NOW) == (True, {"state": "unknown_query_403", "max_age_hours": 2})


def test_across_a_month_boundary_the_last_month_is_read(tables):
    first = datetime(2027, 3, 1, 0, 30, tzinfo=timezone.utc)
    intake_canary.record(CONNECTION, True, 200, "delivered", now=first - timedelta(minutes=45))
    healthy, details = intake_canary.summarise(CONNECTION, now=first)
    assert healthy and details["last_at"] == "2027-02-28T23:45:00Z"


def test_purge_keeps_three_months_of_canary_tables_only(tables):
    for name in ("mtccanary202607", "mtccanary202608", "mtcintake202607"):
        tables.tables[name] = []
    assert intake_canary.purge(CONNECTION, today=date(2026, 11, 20)) == ["mtccanary202607"]
    assert "mtcintake202607" in tables.tables


# --- the proxy side -----------------------------------------------------------

@pytest.fixture
def hourly(intake, monkeypatch):
    monkeypatch.setenv("AzureWebJobsStorage", CONNECTION)
    monkeypatch.delenv("CANARY_TOKEN", raising=False)
    monkeypatch.delenv("CANARY_GUEST_EMAIL", raising=False)

    def no_turnstile(_req, _payload):
        raise AssertionError("Turnstile was called for a canary")

    monkeypatch.setattr(function_app, "_verify_turnstile", no_turnstile)
    return intake


def _hourly_request(ip, token=None):
    payload = intake_canary.payload("6d1f0c2a-3b4c-4d5e-8f60-718293a4b5c6", datetime.now(timezone.utc))
    token = token or intake_canary.hourly_token(CONNECTION, datetime.now(timezone.utc))
    return _form_request(payload, headers={**_request_from(ip), "X-Intake-Canary": token,
                                           "User-Agent": intake_canary.USER_AGENT})


def test_an_hourly_canary_is_a_synthetic_lead_with_no_notification(hourly, monkeypatch):
    for name, value in {"ACS_EMAIL_ENDPOINT": "https://mtc-mail.communication.azure.com",
                        "NOTIFY_SENDER_ADDRESS": "stay@mtcottages.com",
                        "STAFF_ALERT_RECIPIENTS": "stay@mtcottages.com"}.items():
        monkeypatch.setenv(name, value)
    notify, queue = QueueOut(), QueueOut()
    response = _apply(_hourly_request("192.0.2.90"), queue, notify)
    assert response.status_code == 200
    call, = hourly.calls
    assert call["headers"]["X-intake-canary-run"] == "1"
    assert call["payload"]["lastName"] == "Canary"
    assert call["payload"]["email"] == intake_canary.FALLBACK_EMAIL
    assert notify.messages == [] and queue.messages == []


def test_a_failed_hourly_canary_is_answered_502_and_never_queued(hourly):
    hourly.answer = lambda: urllib.error.HTTPError("https://logic.example.test", 500, "x", {}, io.BytesIO(b""))
    notify, queue = QueueOut(), QueueOut()
    response = _apply(_hourly_request("192.0.2.91"), queue, notify)
    assert response.status_code == 502
    assert json.loads(response.body)["reason"] == "http-500"
    assert notify.messages == [] and queue.messages == []


def test_a_stale_hourly_token_still_needs_turnstile(hourly, monkeypatch):
    seen = []
    monkeypatch.setattr(function_app, "_verify_turnstile", lambda _req, _payload: seen.append(1) or (400, "verify"))
    old = intake_canary.hourly_token(CONNECTION, datetime.now(timezone.utc) - timedelta(hours=3))
    assert _apply(_hourly_request("192.0.2.92", token=old)).status_code == 400
    assert seen == [1] and hourly.calls == []


def test_the_timer_records_and_raises_on_failure(tables, monkeypatch):
    monkeypatch.setenv("AzureWebJobsStorage", CONNECTION)
    monkeypatch.setattr(intake_canary, "send", lambda _c, _url: (False, 502, "http_502:http-500", "id-1"))
    with pytest.raises(RuntimeError, match="id-1 failed: HTTP 502"):
        function_app.run_intake_canary(None)
    row, = next(rows for name, rows in tables.tables.items() if name.startswith("mtccanary"))
    assert (row["ok"], row["drill"]) == (False, False)


def test_the_timer_records_a_pass(tables, monkeypatch):
    monkeypatch.setenv("AzureWebJobsStorage", CONNECTION)
    monkeypatch.setattr(intake_canary, "send", lambda _c, _url: (True, 200, "delivered", "id-2"))
    function_app.run_intake_canary(None)
    row, = next(rows for name, rows in tables.tables.items() if name.startswith("mtccanary"))
    assert row["ok"] is True


@pytest.mark.parametrize(("command", "url", "drill"), [
    (b"drill", intake_canary.DRILL_URL, True),
    (b" RUN\n", intake_canary.CANARY_URL, False),
])
def test_the_drill_queue_runs_the_canary_without_raising(tables, monkeypatch, command, url, drill):
    monkeypatch.setenv("AzureWebJobsStorage", CONNECTION)
    seen = []
    monkeypatch.setattr(intake_canary, "send", lambda _c, target: seen.append(target) or (False, 404, "http_404", "id-3"))
    function_app.drill_intake_canary(QueueMessage(command))
    assert seen == [url]
    row, = next(rows for name, rows in tables.tables.items() if name.startswith("mtccanary"))
    assert row["drill"] is drill


def test_an_unknown_drill_command_is_refused(tables):
    with pytest.raises(ValueError, match="drill, run"):
        function_app.drill_intake_canary(QueueMessage(b"https://evil.example/"))


def test_the_drill_route_does_not_exist():
    routes = {route for _handler, route in function_app.app.registered if route}
    assert intake_canary.DRILL_URL.removeprefix("https://stay.mtcottages.com/") not in routes


def test_deep_health_pages_when_the_canary_failed_or_is_missing(deep, monkeypatch):
    monkeypatch.setattr(function_app, "_canary_health", lambda: (False, {"state": "missing", "max_age_hours": 2}))
    response, body = _health()
    assert response.status_code == 503
    assert body["status"] == "degraded" and body["canary"]["state"] == "missing"


def test_deep_health_is_ok_with_a_passing_canary(deep, monkeypatch):
    monkeypatch.setattr(function_app, "_canary_health", lambda: (True, {"state": "ok"}))
    response, body = _health()
    assert response.status_code == 200 and body["canary"] == {"state": "ok"}


def test_the_canary_user_agent_passes_the_front_door_bot_rule():
    """The shared WAF rule BlockBadBots refuses /api/ agents containing these words (scripts/check-edge-clients.py)."""
    path = Path(__file__).resolve().parents[4] / "scripts" / "check-edge-clients.py"
    spec = importlib.util.spec_from_file_location("check_edge_clients", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert not any(word in intake_canary.USER_AGENT.lower() for word in module.BLOCKED_WORDS)
