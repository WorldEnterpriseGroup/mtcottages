//! intake-canary: one end-to-end stay-inquiry check; pages Teams on failure.
//! Configuration is described in crates/intake-canary/src/lib.rs and
//! infra/azure/README.md ("End-to-end canary").

use std::process::ExitCode;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use intake_canary::{Clock, Config, PageConfig, UreqHttp, page_failure, run_canary};

/// Per-request limit; the proxy waits for the Logic App, which waits for Dynamics.
const HTTP_TIMEOUT: Duration = Duration::from_secs(60);

struct SystemClock;

impl Clock for SystemClock {
    fn unix_seconds(&self) -> u64 {
        // A clock before 1970 is a broken runner; 0 still yields a valid date.
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|elapsed| elapsed.as_secs())
            .unwrap_or(0)
    }

    fn sleep(&self, duration: Duration) {
        thread::sleep(duration);
    }
}

fn main() -> ExitCode {
    let env = |name: &str| {
        std::env::var(name)
            .ok()
            .filter(|value| !value.trim().is_empty())
    };
    let page = PageConfig::from_env(&env);
    let http = UreqHttp::new(HTTP_TIMEOUT);
    let submission_id = uuid::Uuid::new_v4().to_string();
    let outcome = Config::from_env(&env).and_then(|config| {
        run_canary(
            &config,
            &http,
            &SystemClock,
            &submission_id,
            &mut |line: String| println!("{line}"),
        )
    });
    match outcome {
        Ok(()) => ExitCode::SUCCESS,
        Err(reason) => {
            eprintln!("ERROR: {reason}");
            eprintln!("PAGE: {}", page_failure(&page, &http, &reason));
            ExitCode::FAILURE
        }
    }
}
