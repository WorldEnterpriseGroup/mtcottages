"""What real guests got from POST /api/apply, for the refused-inquiry alert (WorldEnterpriseGroup/mtcottages#85).

Every real guest inquiry got HTTP 400 for weeks and nothing alerted: the
Function answered, so every liveness check stayed green. This module keeps one
row per guest answer in the Function's own Table Storage (``AzureWebJobsStorage``,
the account analytics already uses) and summarises the recent window for
``/api/health?deep=1``. Deep health answers 503 (``inquiries: guest_refused``
or ``guest_queued``) when any guest was refused, or their lead only queued
because the Logic App did not take it, within the window (#84), and the in-cluster
hourly blackbox probe of deep health (FocusApiary/monitoring-k8s,
``intake-synthetic``) turns that into the platform alert.

A row holds the HTTP status, the stage and reason labels the proxy already
returns (fixed vocabulary), and nothing else: no field value, IP address, user
agent or submission id.

Who counts as a guest: a browser user agent (``Mozilla`` and not a bot or a
headless browser), posting from the stay form's own origin, that is neither a
canary nor a webdriver-controlled browser (the form sends
``X-Automated-Browser: 1`` when ``navigator.webdriver`` is set, which covers
our Playwright smoke and probes). Probes that post without a browser user agent
or an Origin (the blackbox ``intake-synthetic`` checks) never count.
"""

import json
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone

import analytics

logger = logging.getLogger(__name__)

TABLE_PREFIX = "mtcintake"
RETENTION_MONTHS = 3
WINDOW_HOURS = 3
STAY_ORIGIN = "https://stay.mtcottages.com"
AUTOMATED_BROWSER_HEADER = "X-Automated-Browser"
LABEL_PATTERN = re.compile(r"[a-z0-9:,_-]{1,80}")
MAX_ROWS = 5_000
MAX_REFUSAL_KINDS = 8


def table_name(moment, prefix=TABLE_PREFIX):
    return f"{prefix}{moment.year:04d}{moment.month:02d}"


def is_guest(headers, canary=False):
    """True when the request looks like a real guest's browser on the stay form."""
    if canary:
        return False
    user_agent = headers.get("User-Agent", "")
    if "Mozilla" not in user_agent or analytics.is_bot(user_agent):
        return False
    if headers.get(AUTOMATED_BROWSER_HEADER, "").strip():
        return False
    return headers.get("Origin", "").strip().rstrip("/").lower() == STAY_ORIGIN


def _label(value):
    return value if isinstance(value, str) and LABEL_PATTERN.fullmatch(value) else ("" if not value else "other")


def record(connection_string, status, stage="", reason="", now=None):
    """Store one guest answer. Raises analytics.StorageError when it cannot be stored."""
    insert(connection_string, TABLE_PREFIX, {
        "status": int(status),
        "stage": _label(stage),
        "reason": _label(reason),
    }, now)


def insert(connection_string, prefix, fields, now=None):
    """Store one row in the monthly table ``<prefix><YYYYMM>``, keyed by time. Raises analytics.StorageError.

    Shared with the hourly canary's results (intake_canary, #84).
    """
    now = now or datetime.now(timezone.utc)
    account = analytics._account(connection_string)
    name = table_name(now, prefix)
    entity = {
        "PartitionKey": now.date().isoformat(),
        # Sortable by time inside the day; the uuid keeps concurrent rows apart.
        "RowKey": f"{now.strftime('%H%M%S%f')}-{uuid.uuid4().hex}",
        **fields,
    }
    analytics._ensure_table(account, name)
    result, _headers, _body = analytics._request(account, "POST", name, body=entity, extra_headers={"Prefer": "return-no-content"})
    if result == 404:
        with analytics._tables_lock:
            analytics._tables_ready.discard(name)
        analytics._ensure_table(account, name)
        result, _headers, _body = analytics._request(account, "POST", name, body=entity, extra_headers={"Prefer": "return-no-content"})
    if result not in (201, 204):
        raise analytics.StorageError(f"insert_{result}")


def rows_since(account, since, prefix=TABLE_PREFIX, select="PartitionKey,RowKey,status,stage,reason", now=None):
    """Rows newer than ``since`` from ``now``'s monthly table and, across a month boundary, the one before."""
    rows = []
    names = sorted({table_name(since, prefix), table_name(now or datetime.now(timezone.utc), prefix)})
    low_partition = since.date().isoformat()
    low_row = since.strftime("%H%M%S%f")
    for name in names:
        query = {"$filter": f"PartitionKey ge '{low_partition}'", "$select": select}
        while True:
            status, headers, body = analytics._request(account, "GET", f"{name}()", query=query)
            if status == 404:
                break
            if status != 200:
                raise analytics.StorageError(f"query_{status}")
            try:
                values = json.loads(body.decode("utf-8")).get("value", [])
            except (UnicodeDecodeError, json.JSONDecodeError, AttributeError) as error:
                raise analytics.StorageError("query_unreadable") from error
            for value in values:
                if not isinstance(value, dict):
                    continue
                if value.get("PartitionKey") == low_partition and str(value.get("RowKey", "")) < low_row:
                    continue
                rows.append(value)
            if len(rows) >= MAX_ROWS:
                return rows[:MAX_ROWS]
            next_partition = headers.get("x-ms-continuation-NextPartitionKey") if headers else None
            next_row = headers.get("x-ms-continuation-NextRowKey") if headers else None
            if not next_partition:
                break
            query = {**query, "NextPartitionKey": next_partition}
            if next_row:
                query["NextRowKey"] = next_row
    return rows


DELIVERED_STATUS = 200  # apply() answers 200 only when the Logic App accepted the lead.
QUEUED_STATUS = 202  # Intake refused or failed; the lead waits on intake-retry.


def summarise(connection_string, now=None, window_hours=WINDOW_HOURS):
    """(healthy, details) for deep health.

    healthy is False when any real guest got a non-2xx answer, or a 202, in the
    window (#84, Admiral criterion 2: an alert fires on any non-2xx from a
    non-synthetic POST). A 202 counts against health: it means the Logic App (or
    Dynamics 365 behind it) did not take the lead, which is how #85's leads were
    lost while guests saw "received". Another guest getting through does not
    excuse a refused one: the form validates before it posts, so a refusal a
    real browser receives is a lost inquiry or a defect, and at this volume
    (about ten guests a month) each one is worth a look. A storage problem reports
    ``unknown_<reason>`` and stays healthy, like the queue checks: deep health
    must not page on its own plumbing.
    """
    now = now or datetime.now(timezone.utc)
    since = now - timedelta(hours=window_hours)
    try:
        account = analytics._account(connection_string)
        rows = rows_since(account, since, now=now)
    except analytics.StorageError as error:
        return True, {"state": f"unknown_{error.reason}", "window_hours": window_hours}
    statuses = [int(row.get("status", 0) or 0) for row in rows]
    delivered = statuses.count(DELIVERED_STATUS)
    queued = statuses.count(QUEUED_STATUS)
    refused_rows = [row for row, status in zip(rows, statuses) if not 200 <= status < 300]
    kinds = {}
    for row in refused_rows:
        key = ":".join(part for part in (str(row.get("status", "")), row.get("stage", ""), row.get("reason", "")) if part)
        kinds[key] = kinds.get(key, 0) + 1
    top = dict(sorted(kinds.items(), key=lambda item: -item[1])[:MAX_REFUSAL_KINDS])
    healthy = not (refused_rows or queued)
    state = "ok" if healthy else ("guest_refused" if refused_rows else "guest_queued")
    return healthy, {
        "state": state,
        "window_hours": window_hours,
        "guest_delivered": delivered,
        "guest_queued": queued,
        "guest_refused": len(refused_rows),
        "refused": top,
    }


def purge(connection_string, today=None, prefix=TABLE_PREFIX):
    """Delete ``<prefix>`` monthly tables older than RETENTION_MONTHS. Returns the deleted names."""
    today = today or datetime.now(timezone.utc).date()
    account = analytics._account(connection_string)
    month_index = today.year * 12 + today.month - 1 - RETENTION_MONTHS
    oldest_kept = f"{prefix}{month_index // 12:04d}{month_index % 12 + 1:02d}"
    status, _headers, body = analytics._request(account, "GET", "Tables", query={
        "$filter": f"TableName ge '{prefix}' and TableName lt '{oldest_kept}'",
    })
    if status != 200:
        raise analytics.StorageError(f"list_tables_{status}")
    try:
        names = [item.get("TableName", "") for item in json.loads(body.decode("utf-8")).get("value", [])]
    except (UnicodeDecodeError, json.JSONDecodeError, AttributeError) as error:
        raise analytics.StorageError("list_tables_unreadable") from error
    deleted = []
    for name in names:
        if not re.fullmatch(rf"{prefix}\d{{6}}", name or "") or name >= oldest_kept:
            continue
        status, _headers, _body = analytics._request(account, "DELETE", f"Tables('{name}')")
        if status not in (204, 404):
            raise analytics.StorageError(f"delete_table_{status}")
        deleted.append(name)
    return deleted
