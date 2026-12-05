//! End-to-end stay-inquiry canary (WorldEnterpriseGroup/mtcottages#84).
//!
//! Sends one synthetic inquiry through the real public path (Front Door, the
//! apply proxy, the `mtcottages-intake` Logic App, Dynamics 365) and proves
//! every step:
//!
//! 1. The proxy answers 200 with `success: true`: the Logic App created the
//!    lead synchronously. A 202 means it did not (the lead went to
//!    intake-retry) and is a failure.
//! 2. The Logic App run for this submission, found by its clientTrackingId
//!    (the proxy sets it to the submissionId), ended `Succeeded`.
//! 3. `Delete_Canary_D365_Lead` succeeded inside that run, so no canary lead is
//!    left in Dynamics.
//!
//! On any failure the binary pages the Teams intake channel with an Adaptive
//! Card that names the failed step and the pipeline. The canary never carries
//! guest data: the proxy replaces a canary's identity fields with fixed
//! synthetic values, and only a request bearing the canary token is one.
//!
//! Secrets (the canary token, the ARM bearer token, the Teams webhook URL) are
//! read only from files the CI job writes with mode 0600. They never appear in
//! argv, the environment, a log line or a `Debug` rendering: [`Secret`] has a
//! redacting `Debug` and no `Display`. See docs/adr/0001-intake-canary-in-rust.md.

use std::fmt;
use std::fs;
use std::time::Duration;

use serde_json::{Value, json};

/// Logic App workflow runs API version, as used by the Azure portal.
pub const RUNS_API_VERSION: &str = "2016-06-01";
/// The user agent the proxy and the intake-loss count classify as automation.
pub const USER_AGENT: &str = "mtcottages-intake-canary";
/// The Route_Canary action that deletes the canary lead in Dynamics.
pub const CLEANUP_ACTION: &str = "Delete_Canary_D365_Lead";
/// The proxy refuses a canary token shorter than this.
pub const MIN_TOKEN_CHARS: usize = 32;
/// How often the Logic App runs list is read while the run is in progress.
pub const POLL_INTERVAL: Duration = Duration::from_secs(5);
/// The longest reason a page card carries.
pub const PAGE_REASON_CHARS: usize = 400;

const DEFAULT_APPLY_URL: &str = "https://stay.mtcottages.com/api/apply";
const DEFAULT_ORIGIN: &str = "https://stay.mtcottages.com";
const DEFAULT_WORKFLOW: &str = "mtcottages-intake";
const DEFAULT_RESOURCE_GROUP: &str = "mtcottages";
const DEFAULT_RUN_TIMEOUT_SECONDS: u64 = 180;
const MOVE_IN_DAYS_AHEAD: i64 = 30;
const TERMINAL_RUN_STATES: [&str; 6] = [
    "Succeeded",
    "Failed",
    "Cancelled",
    "TimedOut",
    "Aborted",
    "Skipped",
];

/// A credential. Its value is reachable only through [`Secret::expose`].
#[derive(Clone, PartialEq, Eq)]
pub struct Secret(String);

impl Secret {
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    pub fn expose(&self) -> &str {
        &self.0
    }

    /// Replaces every occurrence of the secret in `text` (for error messages
    /// from an HTTP client that may quote the URL it was given).
    pub fn redact(&self, text: &str) -> String {
        if self.0.is_empty() {
            text.to_owned()
        } else {
            text.replace(&self.0, "<redacted>")
        }
    }
}

impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Secret(<redacted>)")
    }
}

/// An HTTP answer of any status: a non-2xx status is data, not an error.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reply {
    pub status: u16,
    pub body: String,
}

/// The HTTP client. `Err` is a transport failure (DNS, TLS, timeout).
pub trait Http {
    fn get(&self, url: &str, headers: &[(&str, &str)]) -> Result<Reply, String>;
    fn post(&self, url: &str, headers: &[(&str, &str)], body: &str) -> Result<Reply, String>;
}

/// Wall-clock time and waiting, injectable for tests.
pub trait Clock {
    fn unix_seconds(&self) -> u64;
    fn sleep(&self, duration: Duration);
}

/// Everything one canary run needs.
#[derive(Debug)]
pub struct Config {
    pub apply_url: String,
    pub origin: String,
    /// `https://management.azure.com/subscriptions/.../workflows/<name>`
    pub workflow_url: String,
    pub run_timeout: Duration,
    pub canary_token: Secret,
    pub arm_token: Secret,
}

/// Where a failure page goes.
#[derive(Debug)]
pub enum PageTarget {
    /// The Teams Workflows webhook URL (a credential).
    Webhook(Secret),
    /// No page is possible; the text says why, for the job log.
    Unavailable(String),
}

#[derive(Debug)]
pub struct PageConfig {
    pub target: PageTarget,
    pub pipeline_url: String,
}

/// Reads one environment variable; empty counts as unset.
pub type Env<'a> = &'a dyn Fn(&str) -> Option<String>;

fn env_or(env: Env<'_>, name: &str, default: &str) -> String {
    env(name).unwrap_or_else(|| default.to_owned())
}

/// Reads a secret from the file named by the environment variable `var`.
/// Errors name the variable and the path, never the contents.
pub fn read_secret_file(env: Env<'_>, var: &str) -> Result<Secret, String> {
    let path = env(var).ok_or_else(|| {
        format!("{var} is not set (the job writes the secret to a 0600 file and names it here)")
    })?;
    let raw =
        fs::read_to_string(&path).map_err(|error| format!("{var}: cannot read {path}: {error}"))?;
    let value = raw.trim();
    if value.is_empty() {
        return Err(format!("{var}: {path} is empty"));
    }
    Ok(Secret::new(value))
}

/// An Azure resource path segment: letters, digits and `-_.()` only, so a
/// setting can never change the shape of the ARM URL.
fn arm_segment(name: &str, value: &str) -> Result<String, String> {
    let ok = !value.is_empty()
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '(' | ')'));
    if ok {
        Ok(value.to_owned())
    } else {
        Err(format!(
            "{name} is not a valid Azure resource name: {value:?}"
        ))
    }
}

impl Config {
    pub fn from_env(env: Env<'_>) -> Result<Self, String> {
        let subscription = env("AZURE_FUNCTION_SUBSCRIPTION_ID")
            .ok_or("AZURE_FUNCTION_SUBSCRIPTION_ID is not set")?;
        let subscription = arm_segment("AZURE_FUNCTION_SUBSCRIPTION_ID", &subscription)?;
        let resource_group = arm_segment(
            "INTAKE_LOGICAPP_RESOURCE_GROUP",
            &env_or(
                env,
                "INTAKE_LOGICAPP_RESOURCE_GROUP",
                DEFAULT_RESOURCE_GROUP,
            ),
        )?;
        let workflow = arm_segment(
            "INTAKE_LOGICAPP_NAME",
            &env_or(env, "INTAKE_LOGICAPP_NAME", DEFAULT_WORKFLOW),
        )?;
        let run_timeout = match env("INTAKE_CANARY_RUN_TIMEOUT_SECONDS") {
            None => DEFAULT_RUN_TIMEOUT_SECONDS,
            Some(raw) => raw
                .parse::<u64>()
                .map_err(|_| format!("INTAKE_CANARY_RUN_TIMEOUT_SECONDS must be a whole number of seconds, not {raw:?}"))?,
        };
        let apply_url = env_or(env, "INTAKE_CANARY_URL", DEFAULT_APPLY_URL);
        if !apply_url.starts_with("https://") {
            return Err(format!(
                "INTAKE_CANARY_URL must be an https URL, not {apply_url:?}"
            ));
        }
        let canary_token = read_secret_file(env, "INTAKE_CANARY_TOKEN_FILE")?;
        if canary_token.expose().chars().count() < MIN_TOKEN_CHARS {
            return Err(format!(
                "the canary token is shorter than {MIN_TOKEN_CHARS} characters; the proxy refuses such a token"
            ));
        }
        let arm_token = read_secret_file(env, "AZURE_ARM_TOKEN_FILE")?;
        Ok(Self {
            apply_url,
            origin: env_or(env, "INTAKE_CANARY_ORIGIN", DEFAULT_ORIGIN),
            workflow_url: format!(
                "https://management.azure.com/subscriptions/{subscription}/resourceGroups/{resource_group}/providers/Microsoft.Logic/workflows/{workflow}"
            ),
            run_timeout: Duration::from_secs(run_timeout),
            canary_token,
            arm_token,
        })
    }
}

impl PageConfig {
    /// Never fails: a missing page target is reported, and the job is red anyway.
    pub fn from_env(env: Env<'_>) -> Self {
        let target = match env("INTAKE_CANARY_PAGE_URL_FILE") {
            None => PageTarget::Unavailable(
                "not configured (set INTAKE_CANARY_PAGE_SECRET_NAME to the Key Vault secret holding the Teams intake webhook)"
                    .to_owned(),
            ),
            Some(_) => match read_secret_file(env, "INTAKE_CANARY_PAGE_URL_FILE") {
                Ok(url) => PageTarget::Webhook(url),
                Err(error) => PageTarget::Unavailable(format!("not sent ({error})")),
            },
        };
        Self {
            target,
            pipeline_url: env("CI_PIPELINE_URL").unwrap_or_default(),
        }
    }
}

/// Days since 1970-01-01 to a proleptic Gregorian (year, month, day).
/// Howard Hinnant's civil_from_days.
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    // day is 1..=31 and month 1..=12 by construction.
    (year, month as u32, day as u32)
}

/// The UTC date 30 days after `unix_seconds`, as YYYY-MM-DD.
pub fn move_in_date(unix_seconds: u64) -> String {
    let days = i64::try_from(unix_seconds / 86_400).unwrap_or(i64::MAX - MOVE_IN_DAYS_AHEAD)
        + MOVE_IN_DAYS_AHEAD;
    let (year, month, day) = civil_from_days(days);
    format!("{year:04}-{month:02}-{day:02}")
}

/// The synthetic inquiry. The proxy overwrites the identity fields anyway.
pub fn payload(submission_id: &str, move_in: &str) -> Value {
    json!({
        "firstName": "Intake",
        "lastName": "Canary",
        "email": "canary@example.invalid",
        "phone": "+1 304 555 0100",
        "stayType": "Something else",
        "preferredLocation": "Open to options",
        "moveInDate": move_in,
        "duration": "Flexible / not sure",
        "occupants": "1",
        "message": "Automated intake check.",
        "termsAccepted": "yes",
        "website": "",
        "submissionId": submission_id,
    })
}

fn parse_json(body: &str, what: &str) -> Result<Value, String> {
    serde_json::from_str(body).map_err(|error| format!("{what} is not JSON: {error}"))
}

fn arm_get(http: &dyn Http, cfg: &Config, url: &str) -> Result<Reply, String> {
    let bearer = format!("Bearer {}", cfg.arm_token.expose());
    http.get(
        url,
        &[
            ("Authorization", bearer.as_str()),
            ("Accept", "application/json"),
        ],
    )
}

/// Runs the canary once. `progress` receives one line per proven step.
pub fn run_canary(
    cfg: &Config,
    http: &dyn Http,
    clock: &dyn Clock,
    submission_id: &str,
    progress: &mut dyn FnMut(String),
) -> Result<(), String> {
    let id = submission_id;

    // 1. One synthetic inquiry through the public path.
    let body = payload(id, &move_in_date(clock.unix_seconds())).to_string();
    let reply = http
        .post(
            &cfg.apply_url,
            &[
                ("X-Intake-Canary", cfg.canary_token.expose()),
                ("Content-Type", "application/json"),
                ("Origin", cfg.origin.as_str()),
            ],
            &body,
        )
        .map_err(|error| {
            format!(
                "POST {} failed: {}",
                cfg.apply_url,
                cfg.canary_token.redact(&error)
            )
        })?;
    match reply.status {
        200 => {}
        202 => {
            return Err(format!(
                "canary {id}: the proxy queued it because the Logic App did not accept it (see deep health and intake-retry)"
            ));
        }
        status => return Err(format!("canary {id}: the proxy answered HTTP {status}")),
    }
    let accepted = parse_json(&reply.body, "the proxy's answer")
        .map(|answer| answer.get("success") == Some(&Value::Bool(true)))
        .unwrap_or(false);
    if !accepted {
        return Err(format!("canary {id}: HTTP 200 without success=true"));
    }
    progress(format!("canary {id}: accepted by the proxy (HTTP 200)"));

    // 2. The Logic App run for this submission, by clientTrackingId.
    let runs_url = format!(
        "{}/runs?api-version={RUNS_API_VERSION}&$filter=ClientTrackingId%20eq%20%27{id}%27",
        cfg.workflow_url
    );
    let deadline = clock
        .unix_seconds()
        .saturating_add(cfg.run_timeout.as_secs());
    let (run_name, run_status) = loop {
        let reply = arm_get(http, cfg, &runs_url).map_err(|error| {
            format!(
                "listing Logic App runs failed: {}",
                cfg.arm_token.redact(&error)
            )
        })?;
        if reply.status != 200 {
            return Err(format!(
                "listing Logic App runs answered HTTP {} (does the identity hold Logic App Operator on it?)",
                reply.status
            ));
        }
        let runs = parse_json(&reply.body, "the Logic App runs list")?;
        let first = &runs["value"][0];
        let name = first["name"].as_str().unwrap_or_default().to_owned();
        let status = first["properties"]["status"]
            .as_str()
            .unwrap_or_default()
            .to_owned();
        if TERMINAL_RUN_STATES.contains(&status.as_str()) {
            break (name, status);
        }
        if clock.unix_seconds() >= deadline {
            let last = if status.is_empty() {
                "none"
            } else {
                status.as_str()
            };
            return Err(format!(
                "canary {id}: no finished Logic App run within {}s (last status: {last})",
                cfg.run_timeout.as_secs()
            ));
        }
        clock.sleep(POLL_INTERVAL);
    };
    if run_status != "Succeeded" {
        return Err(format!(
            "canary {id}: Logic App run {run_name} ended {run_status}"
        ));
    }
    progress(format!("canary {id}: Logic App run {run_name} succeeded"));

    // 3. The canary lead was deleted in the same run.
    let action_url = format!(
        "{}/runs/{run_name}/actions/{CLEANUP_ACTION}?api-version={RUNS_API_VERSION}",
        cfg.workflow_url
    );
    let reply = arm_get(http, cfg, &action_url).map_err(|error| {
        format!(
            "canary {id}: reading {CLEANUP_ACTION} of run {run_name} failed: {}",
            cfg.arm_token.redact(&error)
        )
    })?;
    let cleanup = if reply.status == 200 {
        parse_json(&reply.body, "the cleanup action")?["properties"]["status"]
            .as_str()
            .unwrap_or_default()
            .to_owned()
    } else {
        format!("HTTP {}", reply.status)
    };
    if cleanup != "Succeeded" {
        let shown = if cleanup.is_empty() {
            "missing"
        } else {
            cleanup.as_str()
        };
        return Err(format!(
            "canary {id}: {CLEANUP_ACTION} ended '{shown}'; a canary lead may be left in Dynamics"
        ));
    }
    progress(format!(
        "canary {id}: canary lead deleted; intake is healthy end to end"
    ));
    Ok(())
}

/// The Teams Adaptive Card for a failed canary: the failed step and the
/// pipeline link only. The canary is synthetic, so there is no guest data.
pub fn page_card(reason: &str, pipeline_url: &str) -> Value {
    let reason: String = reason.chars().take(PAGE_REASON_CHARS).collect();
    let actions = if pipeline_url.is_empty() {
        json!([])
    } else {
        json!([{ "type": "Action.OpenUrl", "title": "Open the pipeline", "url": pipeline_url }])
    };
    json!({
        "type": "message",
        "attachments": [{
            "contentType": "application/vnd.microsoft.card.adaptive",
            "content": {
                "type": "AdaptiveCard",
                "version": "1.4",
                "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
                "body": [
                    { "type": "TextBlock", "size": "Large", "weight": "Bolder", "wrap": true, "color": "Attention",
                      "text": "Stay inquiry intake is failing" },
                    { "type": "TextBlock", "wrap": true,
                      "text": "The end-to-end canary (stay.mtcottages.com → apply proxy → Logic App → Dynamics) failed. Real guest inquiries may not be reaching sales." },
                    { "type": "FactSet", "facts": [{ "title": "Failed step", "value": reason }] }
                ],
                "actions": actions
            }
        }]
    })
}

/// Posts the failure card. Never fails a second time: the job is already red,
/// so the outcome comes back as one log line. The webhook URL never appears in it.
pub fn page_failure(page: &PageConfig, http: &dyn Http, reason: &str) -> String {
    let url = match &page.target {
        PageTarget::Unavailable(why) => {
            return format!("{why}; the red scheduled pipeline is the only signal");
        }
        PageTarget::Webhook(url) => url,
    };
    let card = page_card(reason, &page.pipeline_url).to_string();
    match http.post(url.expose(), &[("Content-Type", "application/json")], &card) {
        Ok(reply) if (200..300).contains(&reply.status) => {
            format!("sent to the Teams intake channel (HTTP {})", reply.status)
        }
        Ok(reply) => format!(
            "the Teams webhook answered HTTP {}; the red scheduled pipeline is the only signal",
            reply.status
        ),
        Err(error) => format!(
            "the Teams webhook could not be reached ({}); the red scheduled pipeline is the only signal",
            url.redact(&error)
        ),
    }
}

/// [`Http`] over ureq with rustls. Every request carries [`USER_AGENT`].
pub struct UreqHttp {
    agent: ureq::Agent,
}

impl UreqHttp {
    pub fn new(timeout: Duration) -> Self {
        let config = ureq::Agent::config_builder()
            .timeout_global(Some(timeout))
            .http_status_as_error(false)
            .build();
        Self {
            agent: config.into(),
        }
    }
}

fn into_reply(mut response: ureq::http::Response<ureq::Body>) -> Result<Reply, String> {
    let status = response.status().as_u16();
    let body = response
        .body_mut()
        .read_to_string()
        .map_err(|error| format!("reading the HTTP {status} answer failed: {error}"))?;
    Ok(Reply { status, body })
}

impl Http for UreqHttp {
    fn get(&self, url: &str, headers: &[(&str, &str)]) -> Result<Reply, String> {
        let mut request = self.agent.get(url).header("User-Agent", USER_AGENT);
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
        into_reply(request.call().map_err(|error| error.to_string())?)
    }

    fn post(&self, url: &str, headers: &[(&str, &str)], body: &str) -> Result<Reply, String> {
        let mut request = self.agent.post(url).header("User-Agent", USER_AGENT);
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
        into_reply(request.send(body).map_err(|error| error.to_string())?)
    }
}

#[cfg(test)]
mod tests;
