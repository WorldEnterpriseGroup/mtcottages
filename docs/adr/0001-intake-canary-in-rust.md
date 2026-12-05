# ADR 0001: The end-to-end intake canary is a Rust binary run by the existing pipeline

- Status: accepted
- Issue: WorldEnterpriseGroup/mtcottages#84 (gate for #63, #77, #93 and #14)
- Replaces: `infra/azure/intake-canary.sh` (#16) and the Python canary proposed in !80 (closed)

## Context

The stay inquiry path is Front Door, the apply proxy (Azure Function) on
`stay.mtcottages.com`, the `mtcottages-intake` Logic App and Dynamics 365.
#84 asks for a fix-forward gate: a check that proves the whole path works and
pages a person when it does not, so later intake changes can ship against it.

A bash canary existed since #16 but never ran: no pipeline schedule set
`INTAKE_CANARY_ENABLED`, so `canary:intake` was never created (root cause on
#84, note 531693). The platform alerts that would back it up (Front Door non-2xx
and Logic App `RunsFailed`/no runs, infra#896; Teams paging,
monitoring-k8s#33) are also still open.

The CEO p0 rule (#84 note 484377) stops new Python or Go feature work. New
code goes on the Rust stack, and where a repo has no Rust home the first slice
creates it. This repo had none.

## Decision

1. **A Cargo workspace at the repo root** (`Cargo.toml`, `Cargo.lock`,
   `crates/`) is the Rust home for this repo's tooling. The first member is
   `crates/intake-canary`.
2. **The canary logic is Rust.** It posts one synthetic inquiry with the canary
   token, requires 200 with `success: true`, finds the Logic App run by its
   clientTrackingId (the submissionId), requires `Succeeded`, requires
   `Delete_Canary_D365_Lead` to have succeeded, and on any failure posts the
   "Stay inquiry intake is failing" Adaptive Card to the Teams intake channel.
   HTTP and time sit behind traits, so every branch is unit tested without a
   network. Dependencies are kept to ureq (rustls), serde_json and uuid.
3. **It runs in the existing GitLab pipeline**, not a new service.
   `rust:intake-canary` (stage package) runs fmt, clippy with warnings as
   errors, the tests and a static musl release build on merge requests that
   touch the crate, and on every canary pipeline. `canary:intake` (stage smoke,
   azure-deploy runner, no checkout) receives the binary as an artifact.
4. **Secrets reach the binary only as 0600 files.** The job shell signs in with
   the runner-mounted certificate and writes the canary token (Key Vault
   `omlab-secrets`, secret `mtcottages-intake-canary-token`), an ARM access
   token and the Teams webhook (the Key Vault secret named by
   `INTAKE_CANARY_PAGE_SECRET_NAME`) to files, and passes only their paths.
   The binary's `Secret` type has no `Display` and a redacting `Debug`, and
   transport errors are redacted before they are printed. The shell stays in
   YAML because `az login` with the certificate is the platform's supported
   path on that runner; it holds no canary logic.
5. **The bash canary is removed** in the same change, so there is one canary.

## Consequences

- Turning it on is unchanged and is listed in `infra/azure/README.md`
  ("End-to-end canary"): the Key Vault secret and roles, the Function's
  `CANARY_TOKEN` and `CANARY_GUEST_EMAIL`, the Route_Canary definition, then a
  `gh-pages` pipeline schedule with `INTAKE_CANARY_ENABLED=true` every 15
  minutes and `INTAKE_CANARY_PAGE_SECRET_NAME` set.
- Paging is proven by a drill: one run with `INTAKE_CANARY_URL` pointed at a
  route that does not exist fails on step 1 and posts the card.
- The canary skips Turnstile, so a guest-only failure (#85) stays covered by
  `smoke:apply-proxy` and the stage-labelled 400s, not by this check.
- It does not replace the infra#896 alerts or monitoring-k8s#33 paging: a
  broken runner or a stopped schedule is silent here, and those alerts catch it.
- Log retention is unchanged (30 days, FocusApiary/storage#152).
- The next Rust tool in this repo joins the workspace as another crate under
  `crates/` and reuses the `rust:` job pattern.
