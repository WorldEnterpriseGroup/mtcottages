//! Unit tests for the canary against a scripted HTTP fake and a fake clock.

use std::cell::{Cell, RefCell};
use std::collections::VecDeque;
use std::io::Write;

use super::*;

const TOKEN: &str = "canary-token-0123456789abcdef0123456789abcdef";
const ARM: &str = "arm-bearer-token-value";
const HOOK: &str = "https://example.invalid/workflows/hook?sig=webhook-signature";
const ID: &str = "5f0c4f9e-0000-4000-8000-000000000001";
const WORKFLOW: &str = "https://management.azure.com/subscriptions/sub-1/resourceGroups/mtcottages/providers/Microsoft.Logic/workflows/mtcottages-intake";

#[derive(Debug, Clone)]
struct Sent {
    method: &'static str,
    url: String,
    headers: Vec<(String, String)>,
    body: String,
}

/// Answers requests in order from a script and records what was sent.
#[derive(Default)]
struct FakeHttp {
    answers: RefCell<VecDeque<Result<Reply, String>>>,
    sent: RefCell<Vec<Sent>>,
}

impl FakeHttp {
    fn new(answers: Vec<Result<Reply, String>>) -> Self {
        Self {
            answers: RefCell::new(answers.into()),
            sent: RefCell::default(),
        }
    }

    fn answer(
        &self,
        method: &'static str,
        url: &str,
        headers: &[(&str, &str)],
        body: &str,
    ) -> Result<Reply, String> {
        self.sent.borrow_mut().push(Sent {
            method,
            url: url.to_owned(),
            headers: headers
                .iter()
                .map(|(k, v)| ((*k).to_owned(), (*v).to_owned()))
                .collect(),
            body: body.to_owned(),
        });
        self.answers
            .borrow_mut()
            .pop_front()
            .unwrap_or_else(|| panic!("unexpected {method} {url}"))
    }

    fn sent(&self) -> Vec<Sent> {
        self.sent.borrow().clone()
    }
}

impl Http for FakeHttp {
    fn get(&self, url: &str, headers: &[(&str, &str)]) -> Result<Reply, String> {
        self.answer("GET", url, headers, "")
    }

    fn post(&self, url: &str, headers: &[(&str, &str)], body: &str) -> Result<Reply, String> {
        self.answer("POST", url, headers, body)
    }
}

/// Starts at 2025-12-15T12:00:00Z; sleeping advances it.
struct FakeClock {
    now: Cell<u64>,
    slept: Cell<u64>,
}

impl FakeClock {
    fn new() -> Self {
        Self {
            now: Cell::new(1_765_800_000),
            slept: Cell::new(0),
        }
    }
}

impl Clock for FakeClock {
    fn unix_seconds(&self) -> u64 {
        self.now.get()
    }

    fn sleep(&self, duration: Duration) {
        self.now.set(self.now.get() + duration.as_secs());
        self.slept.set(self.slept.get() + 1);
    }
}

fn ok(status: u16, body: &str) -> Result<Reply, String> {
    Ok(Reply {
        status,
        body: body.to_owned(),
    })
}

fn runs(status: &str) -> Result<Reply, String> {
    ok(
        200,
        &json!({ "value": [{ "name": "08584", "properties": { "status": status } }] }).to_string(),
    )
}

fn action(status: &str) -> Result<Reply, String> {
    ok(
        200,
        &json!({ "properties": { "status": status } }).to_string(),
    )
}

fn config() -> Config {
    Config {
        apply_url: "https://stay.mtcottages.com/api/apply".to_owned(),
        origin: "https://stay.mtcottages.com".to_owned(),
        workflow_url: WORKFLOW.to_owned(),
        run_timeout: Duration::from_secs(180),
        canary_token: Secret::new(TOKEN),
        arm_token: Secret::new(ARM),
    }
}

fn run(cfg: &Config, http: &FakeHttp, clock: &FakeClock) -> (Result<(), String>, Vec<String>) {
    let mut lines = Vec::new();
    let outcome = run_canary(cfg, http, clock, ID, &mut |line| lines.push(line));
    (outcome, lines)
}

/// Every failure message and progress line is safe to print.
fn assert_no_secret(texts: &[&str]) {
    for text in texts {
        for secret in [TOKEN, ARM, HOOK] {
            assert!(!text.contains(secret), "a secret leaked into {text:?}");
        }
    }
}

fn fail(answers: Vec<Result<Reply, String>>) -> String {
    let http = FakeHttp::new(answers);
    let (outcome, lines) = run(&config(), &http, &FakeClock::new());
    let error = outcome.expect_err("the canary must fail");
    assert_no_secret(&[error.as_str()]);
    assert_no_secret(&lines.iter().map(String::as_str).collect::<Vec<_>>());
    error
}

#[test]
fn a_healthy_intake_passes_and_proves_each_step() {
    let http = FakeHttp::new(vec![
        ok(200, r#"{"success":true}"#),
        runs("Running"),
        runs("Succeeded"),
        action("Succeeded"),
    ]);
    let clock = FakeClock::new();
    let (outcome, lines) = run(&config(), &http, &clock);
    assert_eq!(outcome, Ok(()));
    assert_eq!(lines.len(), 3);
    assert!(lines[2].ends_with("intake is healthy end to end"));
    assert_eq!(clock.slept.get(), 1);

    let sent = http.sent();
    assert_eq!(sent.len(), 4);
    let post = &sent[0];
    assert_eq!(
        (post.method, post.url.as_str()),
        ("POST", "https://stay.mtcottages.com/api/apply")
    );
    assert!(
        post.headers
            .contains(&("X-Intake-Canary".to_owned(), TOKEN.to_owned()))
    );
    assert!(post.headers.contains(&(
        "Origin".to_owned(),
        "https://stay.mtcottages.com".to_owned()
    )));
    let body: Value = serde_json::from_str(&post.body).expect("payload is JSON");
    assert_eq!(body["submissionId"], ID);
    assert_eq!(body["moveInDate"], "2026-01-14");
    assert_eq!(body["termsAccepted"], "yes");

    let filter = format!(
        "{WORKFLOW}/runs?api-version=2016-06-01&$filter=ClientTrackingId%20eq%20%27{ID}%27"
    );
    assert_eq!(sent[1].url, filter);
    assert!(
        sent[1]
            .headers
            .contains(&("Authorization".to_owned(), format!("Bearer {ARM}")))
    );
    assert_eq!(
        sent[3].url,
        format!("{WORKFLOW}/runs/08584/actions/Delete_Canary_D365_Lead?api-version=2016-06-01")
    );
    assert_no_secret(&lines.iter().map(String::as_str).collect::<Vec<_>>());
}

#[test]
fn a_queued_inquiry_fails() {
    assert!(fail(vec![ok(202, r#"{"success":true}"#)]).contains("the proxy queued it"));
}

#[test]
fn any_other_status_fails_with_the_status() {
    assert!(fail(vec![ok(503, "")]).ends_with("the proxy answered HTTP 503"));
}

#[test]
fn a_200_without_success_fails() {
    assert!(fail(vec![ok(200, r#"{"success":false}"#)]).ends_with("HTTP 200 without success=true"));
    assert!(fail(vec![ok(200, "<html>")]).ends_with("HTTP 200 without success=true"));
}

#[test]
fn a_transport_error_never_echoes_the_token() {
    let error = fail(vec![Err(format!(
        "connection reset while sending X-Intake-Canary: {TOKEN}"
    ))]);
    assert!(error.starts_with("POST https://stay.mtcottages.com/api/apply failed"));
    assert!(error.contains("<redacted>"));
}

#[test]
fn a_failed_run_fails() {
    let error = fail(vec![ok(200, r#"{"success":true}"#), runs("Failed")]);
    assert!(error.ends_with("Logic App run 08584 ended Failed"));
}

#[test]
fn a_run_that_never_finishes_times_out() {
    let mut answers = vec![ok(200, r#"{"success":true}"#)];
    answers.extend((0..=37).map(|_| runs("Running")));
    let error = fail(answers);
    assert!(
        error.ends_with("no finished Logic App run within 180s (last status: Running)"),
        "{error}"
    );
}

#[test]
fn a_missing_run_reports_none() {
    let mut answers = vec![ok(200, r#"{"success":true}"#)];
    answers.extend((0..=37).map(|_| ok(200, r#"{"value":[]}"#)));
    assert!(fail(answers).ends_with("(last status: none)"));
}

#[test]
fn a_forbidden_runs_list_names_the_role() {
    let error = fail(vec![ok(200, r#"{"success":true}"#), ok(403, "{}")]);
    assert!(error.contains("HTTP 403") && error.contains("Logic App Operator"));
}

#[test]
fn a_failed_cleanup_fails() {
    let error = fail(vec![
        ok(200, r#"{"success":true}"#),
        runs("Succeeded"),
        action("Failed"),
    ]);
    assert!(error.ends_with(
        "Delete_Canary_D365_Lead ended 'Failed'; a canary lead may be left in Dynamics"
    ));
    let error = fail(vec![
        ok(200, r#"{"success":true}"#),
        runs("Succeeded"),
        ok(404, ""),
    ]);
    assert!(error.contains("ended 'HTTP 404'"));
}

#[test]
fn move_in_is_thirty_days_ahead_in_utc() {
    assert_eq!(move_in_date(0), "1970-01-31");
    // 2028-02-10T00:00:00Z: leap February.
    assert_eq!(move_in_date(1_833_753_600), "2028-03-11");
    // 2099-12-31T23:59:59Z.
    assert_eq!(move_in_date(4_102_444_799), "2100-01-30");
}

#[test]
fn a_secret_never_renders() {
    let secret = Secret::new(TOKEN);
    assert_eq!(format!("{secret:?}"), "Secret(<redacted>)");
    let rendered = format!("{:?}", config());
    assert_no_secret(&[rendered.as_str()]);
    let page = PageConfig {
        target: PageTarget::Webhook(Secret::new(HOOK)),
        pipeline_url: String::new(),
    };
    assert_no_secret(&[format!("{page:?}").as_str()]);
}

fn temp_secret(name: &str, contents: &str) -> String {
    let path =
        std::env::temp_dir().join(format!("intake-canary-test-{}-{name}", std::process::id()));
    let mut file = fs::File::create(&path).expect("create temp secret");
    file.write_all(contents.as_bytes())
        .expect("write temp secret");
    path.to_string_lossy().into_owned()
}

#[test]
fn config_reads_secrets_from_files_and_validates_settings() {
    let token = temp_secret("token", &format!("{TOKEN}\n"));
    let arm = temp_secret("arm", ARM);
    let short = temp_secret("short", "too-short");
    let vars = |extra: &[(&str, &str)]| {
        let mut all = vec![
            (
                "AZURE_FUNCTION_SUBSCRIPTION_ID".to_owned(),
                "sub-1".to_owned(),
            ),
            ("INTAKE_CANARY_TOKEN_FILE".to_owned(), token.clone()),
            ("AZURE_ARM_TOKEN_FILE".to_owned(), arm.clone()),
        ];
        all.extend(
            extra
                .iter()
                .map(|(k, v)| ((*k).to_owned(), (*v).to_owned())),
        );
        all
    };
    let load = |pairs: Vec<(String, String)>| {
        let env = move |name: &str| {
            pairs
                .iter()
                .rev()
                .find(|(k, _)| k == name)
                .map(|(_, v)| v.clone())
        };
        Config::from_env(&env)
    };

    let cfg = load(vars(&[])).expect("defaults load");
    assert_eq!(cfg.workflow_url, WORKFLOW);
    assert_eq!(cfg.canary_token.expose(), TOKEN);
    assert_eq!(cfg.run_timeout, Duration::from_secs(180));

    let error = load(vec![]).expect_err("no subscription");
    assert_eq!(error, "AZURE_FUNCTION_SUBSCRIPTION_ID is not set");
    let error =
        load(vars(&[("INTAKE_LOGICAPP_RESOURCE_GROUP", "rg/../other")])).expect_err("bad group");
    assert!(error.contains("not a valid Azure resource name"));
    let error =
        load(vars(&[("INTAKE_CANARY_RUN_TIMEOUT_SECONDS", "3m")])).expect_err("bad timeout");
    assert!(error.contains("whole number of seconds"));
    let error = load(vars(&[(
        "INTAKE_CANARY_URL",
        "http://stay.mtcottages.com/api/apply",
    )]))
    .expect_err("http");
    assert!(error.contains("https URL"));
    let error =
        load(vars(&[("INTAKE_CANARY_TOKEN_FILE", short.as_str())])).expect_err("short token");
    assert!(error.contains("shorter than 32"));
    assert!(!error.contains("too-short"));
    let error =
        load(vars(&[("AZURE_ARM_TOKEN_FILE", "/nonexistent/arm")])).expect_err("missing file");
    assert!(error.starts_with("AZURE_ARM_TOKEN_FILE: cannot read /nonexistent/arm"));

    for path in [token, arm, short] {
        fs::remove_file(path).expect("remove temp secret");
    }
}

#[test]
fn the_page_card_names_the_step_and_the_pipeline() {
    let card = page_card(&"x".repeat(500), "https://git.example/p/1");
    let content = &card["attachments"][0]["content"];
    assert_eq!(content["body"][0]["text"], "Stay inquiry intake is failing");
    assert_eq!(
        content["body"][2]["facts"][0]["value"]
            .as_str()
            .map(str::len),
        Some(PAGE_REASON_CHARS)
    );
    assert_eq!(content["actions"][0]["url"], "https://git.example/p/1");
    assert_eq!(
        page_card("step", "")["attachments"][0]["content"]["actions"],
        json!([])
    );
}

#[test]
fn paging_posts_the_card_and_never_prints_the_webhook() {
    let page = PageConfig {
        target: PageTarget::Webhook(Secret::new(HOOK)),
        pipeline_url: "https://git.example/p/1".to_owned(),
    };
    let http = FakeHttp::new(vec![ok(202, "")]);
    assert_eq!(
        page_failure(&page, &http, "canary x: the proxy answered HTTP 503"),
        "sent to the Teams intake channel (HTTP 202)"
    );
    let sent = http.sent();
    assert_eq!(sent[0].url, HOOK);
    let card: Value = serde_json::from_str(&sent[0].body).expect("card is JSON");
    assert_eq!(
        card["attachments"][0]["content"]["body"][2]["facts"][0]["value"],
        "canary x: the proxy answered HTTP 503"
    );

    let http = FakeHttp::new(vec![Err(format!("dns failed for {HOOK}"))]);
    let line = page_failure(&page, &http, "step");
    assert!(line.starts_with("the Teams webhook could not be reached"));
    assert_no_secret(&[line.as_str()]);

    let http = FakeHttp::new(vec![ok(400, "")]);
    assert!(page_failure(&page, &http, "step").starts_with("the Teams webhook answered HTTP 400"));
}

#[test]
fn an_unconfigured_page_sends_nothing() {
    let none = |_: &str| None;
    let page = PageConfig::from_env(&none);
    let http = FakeHttp::default();
    assert!(page_failure(&page, &http, "step").starts_with("not configured"));
    assert!(http.sent().is_empty());

    let env = |name: &str| {
        (name == "INTAKE_CANARY_PAGE_URL_FILE").then(|| "/nonexistent/page".to_owned())
    };
    let page = PageConfig::from_env(&env);
    assert!(
        page_failure(&page, &FakeHttp::default(), "step")
            .starts_with("not sent (INTAKE_CANARY_PAGE_URL_FILE: cannot read")
    );
}
