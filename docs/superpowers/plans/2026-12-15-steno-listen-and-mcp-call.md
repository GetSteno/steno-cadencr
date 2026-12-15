# Sténo: `list_meetings`, `steno mcp call` and `steno listen` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give outside programs (first of all the CadencR tab) a read-only listing of recent
meetings, one-shot MCP tool calls from the command line, and explicit start / stop / status of
listening, without ever exposing a confidential meeting.

**Architecture:** Everything a program may *read* goes through the existing MCP server's
`call_tool` (one place for the confidentiality rules), reachable once per process with
`steno mcp call`. Listening state is read from the database opened read-only (heartbeat + live
meeting). Start and stop are passed to the running app as new desktop actions (`--start`,
`--stop`, `--title=`) through `tauri-plugin-single-instance`, like `--toggle`; the CLI never
launches the app.

**Tech Stack:** Rust 2024 (MSRV 1.94), clap, serde_json, Tauri 2. Repository: Sténo
(`origin` = the Sténo GitHub repository), branch `listen-and-mcp-call` from an up-to-date
`origin/main`, in a worktree **outside** `~/projects/Steno` (that clone must stay clean on `main`):
`git -C ~/projects/Steno worktree add ~/projects/Steno-listen -b listen-and-mcp-call origin/main`.

**Spec:** `~/projects/steno-cadencr/docs/superpowers/specs/2026-12-15-steno-cadencr-tab-design.md`
(section "1. Sténo PR"). Read `AGENTS.md` of the Sténo repository before starting.

## Global Constraints

- All code comments, test names, logs, commits, docs in **English**; do not translate existing French.
- Every user-facing CLI message in both languages with `steno_core::i18n::tr(lang, fr, en)`
  (`saved_lang()` in `crates/steno-cli/src/main.rs` gives the language).
- No `unwrap` / `expect` / `panic!` outside tests; no `unsafe`; no `std::env::set_var`.
- Never return or print a confidential meeting, its title or id, or the fact that a live meeting
  is confidential. `listen status` says only `listening` and `app_running`.
- Listening starts or stops only because a caller asked (`listen start` / `stop`); the CLI never
  launches the app.
- The database is opened **read-only** by `mcp call` and `listen` (`Db::open_read_only`, as
  `steno mcp` does): never `open_core`, never the heartbeat.
- Meeting title from outside: one line, at most **200** characters, cleaned by `checked_line`.
- Project at start: `--project <id or name>` on the CLI, resolved among **non-archived** projects
  (`db.list_projects(false)`, confidential ones included: the user's own command), unknown or
  archived → refused; the app only ever gets `--project=<id>` and starts with
  `Core::start_meeting_in(title, false, project_id)`. Listing projects needs no new code:
  `steno mcp call list_projects` (confidential and archived left out).
- Start / stop wait for the app to confirm: poll every **200 ms**, give up after **15 s**.
- No new dependency. Made-up data only in tests and docs (e.g. « Revue Nova », « Point d'équipe Atlas »).
- Docs in the same PR: `docs/contracts.md`, `docs/cli.md`, `README.md` + `README.fr.md` (CLI row),
  `agent/skills/steno/SKILL.md` (tools table, French like the rest of that file).

## Review Focus

1. A title that looks like a flag or a `.steno` path (`--stop`, `notes.steno`, `-x`) must stay a
   title: passed as the single argument `--title=<title>`, never read as an action or a file
   (Task 4 test `title_is_never_an_action_or_a_file`).
2. A confidential meeting being listened to: `listen status` → `{"listening":true,"app_running":true}`,
   `list_meetings` does not list it (Task 1 test `list_meetings_hides_confidential_and_planned`,
   Task 3 test `listen_state_counts_a_confidential_live_meeting`).
3. A `live` meeting left by a crash (no fresh heartbeat) → `listening:false, app_running:false`,
   and `listen start` refuses with "Sténo n'est pas ouvert" (Task 3 test
   `listen_state_ignores_a_live_meeting_without_the_app`, Task 5 test `start_refuses_without_the_app`).
4. The app accepts the action but never starts (microphone refused, sidecar crash) → `listen start`
   exits 1 after 15 s with a message, never hangs (Task 5 test `start_times_out_when_nothing_changes`).
5. `steno mcp call` with an unknown tool, `--args` not a JSON object, or a string over 2,000
   characters → exit 1, message on stderr, **nothing** on stdout (Task 2 test
   `mcp_call_errors_go_to_stderr_only`).
6. A project named by a name that is also a number, or archived since the tab listed it:
   `--project 42` is the id 42 first, else a project named « 42 »; an archived one → exit 1
   « projet introuvable ou archivé », the app is not called (Task 5 test `resolve_project_by_id_or_name`).

---

### Task 1: MCP tool `list_meetings`

**Files:**
- Modify: `crates/steno-cli/src/mcp.rs` (`tools()`, `call_tool`, tests; tool count 10 → 11 in `protocole_mcp`)
- Modify: `crates/steno-cli/tests/cli.rs` (`serveur_mcp_lecture_seule`: expected tool names)
- Modify: `docs/contracts.md` (§ "MCP requests", after the `list_extracts` paragraph)
- Modify: `agent/skills/steno/SKILL.md` (tools table)

**Interfaces:**
- Produces: tool `list_meetings`, arguments `project?`, `from?`, `to?` (ISO dates, included),
  `offset?`, `limit?` (same paging as `list_actions`: default 100, max 500). Result
  `{"meetings": [{"id", "title", "started_at", "ended_at", "status", "project_id", "tags", "has_report"}], "next_offset"}`.
  `tags` is `[]` when none. Most recent first. Planned meetings and confidential meetings left out
  **before** the page is cut.

- [ ] **Step 1: Write the failing tests** in `mcp.rs` `mod tests`:

```rust
#[test]
fn list_meetings_hides_confidential_and_planned() {
    let db = Db::open_in_memory().unwrap();
    let mut old = meeting("old", "Revue Nova");
    old.started_at = "2026-11-20T10:00:00+01:00".into();
    db.insert_meeting(&old).unwrap();
    let mut secret = meeting("secret", "Budget confidentiel");
    secret.confidential = true;
    secret.status = "live".into();
    db.insert_meeting(&secret).unwrap();
    let mut next = meeting("next", "Point futur");
    next.status = "planned".into();
    next.started_at = "2026-12-30T10:00:00+01:00".into();
    db.insert_meeting(&next).unwrap();
    db.insert_meeting(&meeting("pub", "Point d'équipe Atlas")).unwrap(); // 2026-11-26
    let r = call_tool(&db, "list_meetings", &json!({})).unwrap();
    let ids: Vec<&str> = r["meetings"].as_array().unwrap().iter().map(|m| m["id"].as_str().unwrap()).collect();
    assert_eq!(ids, ["pub", "old"]);
    assert_eq!(r["next_offset"], Value::Null);
    assert!(!r.to_string().contains("confidentiel"));
    assert_eq!(r["meetings"][0]["has_report"], false);
    assert_eq!(r["meetings"][0]["tags"], json!([]));
}

#[test]
fn list_meetings_pages_after_leaving_confidential_out() {
    // 3 public meetings and 2 confidential ones interleaved; limit 2 → 2 public, next_offset 2,
    // then offset 2 → the third public one, next_offset null.
}
```

  Also add `"list_meetings"` (last) to the expected names in `cli.rs::serveur_mcp_lecture_seule`
  and set the count in `protocole_mcp` to 11.

- [ ] **Step 2: Run them to see them fail**

Run: `cargo test -p steno-cli list_meetings`
Expected: FAIL (`outil inconnu : list_meetings`).

- [ ] **Step 3: Implement** the tool entry in `tools()` (French description like the others:
  « Réunions récentes, la plus récente d'abord (sans les réunions prévues). Par pages : … »;
  schema `{"project": PROJECT, "from": …, "to": …, "offset": OFFSET, "limit": LIMIT}`, none
  required, `readOnlyHint`) and the `"list_meetings"` arm of `call_tool`:
  `db.list_meetings(&MeetingFilter { from, to, project_id: project, planned: Some(false), limit: Some(5000), ..Default::default() })`,
  drop `confidential`, map to the item shape above (`has_report: db.get_report(&id)?.is_some()`
  computed only for the items of the page), then `list_page(items, a, "meetings")`.
  Map the page first, then compute `has_report`, so at most 500 report lookups.

- [ ] **Step 4: Run the tests**

Run: `cargo test -p steno-cli mcp && cargo test -p steno-cli --test cli serveur_mcp_lecture_seule`
Expected: PASS (including `kept_audio_is_absent_from_every_tool` and `person_pages_are_absent_from_every_tool`, which loop over every tool).

- [ ] **Step 5: Docs.** `docs/contracts.md` § MCP requests: a paragraph for `list_meetings` (arguments,
  item shape, paging, planned and confidential left out before the page is cut). `SKILL.md`: one
  table row « `list_meetings` | Réunions récentes, la plus récente d'abord (`project`, `from` / `to`),
  sans les réunions prévues. Par pages comme `list_decisions`. »

- [ ] **Step 6: Commit** — `git commit -m "MCP: list recent meetings (list_meetings)"`

---

### Task 2: `steno mcp call <tool> [--args <JSON>]`

**Files:**
- Modify: `crates/steno-cli/src/mcp.rs` (new `call_once`, tests)
- Modify: `crates/steno-cli/src/main.rs` (`Cmd::Mcp` gets an optional subcommand)
- Modify: `crates/steno-cli/tests/cli.rs` (integration tests)
- Modify: `docs/cli.md` (« Your agent » table), `README.md` / `README.fr.md` (CLI row: add `steno mcp call <tool>`)

**Interfaces:**
- Consumes: `call_tool(db, name, &Value)`, `checked_args(Value)`, `tools()` from `mcp.rs`; `list_meetings` (Task 1).
- Produces: `pub(crate) fn call_once(db: &Db, name: &str, args: Option<&str>) -> anyhow::Result<Value>`
  in `mcp.rs`: unknown tool → error `outil inconnu : <name>`; `args` not valid JSON or not an
  object → error `--args : objet JSON attendu`; then `checked_args` and `call_tool`.
  CLI: `steno mcp` (no subcommand) still serves stdio unchanged; `steno mcp call <tool> [--args <json>]`
  prints `serde_json::to_string(&value)` + newline on stdout, exit 0; on error, nothing on stdout,
  `Erreur : <message>` / `Error: <message>` on stderr, exit 1. Same "database not found" refusal
  as `steno mcp`.

- [ ] **Step 1: Write the failing tests.** Unit, in `mcp.rs`:

```rust
#[test]
fn call_once_answers_like_tools_call() {
    let db = Db::open_in_memory().unwrap();
    db.insert_meeting(&meeting("pub", "Point d'équipe Atlas")).unwrap();
    let once = call_once(&db, "get_report", Some(r#"{"id":"pub"}"#)).unwrap();
    let msg = json!({"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_report","arguments":{"id":"pub"}}});
    assert_eq!(once, handle(&db, &msg).unwrap()["result"]["structuredContent"]);
    assert!(call_once(&db, "list_meetings", None).unwrap()["meetings"].is_array());
}

#[test]
fn call_once_refuses_bad_calls() {
    let db = Db::open_in_memory().unwrap();
    assert!(call_once(&db, "nope", None).is_err());
    assert!(call_once(&db, "get_report", Some("[1]")).is_err());
    assert!(call_once(&db, "get_report", Some("{")).is_err());
    assert!(call_once(&db, "search_meetings", Some(&format!(r#"{{"query":"{}"}}"#, "a".repeat(2001)))).is_err());
}
```

  Integration, in `cli.rs` (uses `home()`, the simulated daily):

```rust
#[test]
fn mcp_call_prints_one_json_line() {
    let h = home();
    let out = steno(&h).args(["mcp", "call", "list_meetings"]).output().unwrap();
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
    let v: serde_json::Value = serde_json::from_slice(&out.stdout).unwrap();
    assert_eq!(v["meetings"][0]["id"], meeting_id(&h));
}

#[test]
fn mcp_call_errors_go_to_stderr_only() {
    let h = home();
    for args in [&["mcp", "call", "nope"][..], &["mcp", "call", "get_report", "--args", "[]"]] {
        let out = steno(&h).args(args).output().unwrap();
        assert_eq!(out.status.code(), Some(1), "{args:?}");
        assert!(out.stdout.is_empty(), "{args:?}");
        assert!(String::from_utf8_lossy(&out.stderr).contains("Erreur"), "{args:?}");
    }
}
```

- [ ] **Step 2: Run them to see them fail**

Run: `cargo test -p steno-cli call_once && cargo test -p steno-cli --test cli mcp_call`
Expected: FAIL (function / subcommand missing).

- [ ] **Step 3: Implement** `call_once` (reuse the "known tool" check of `tool_call`: extract it
  as `fn known_tool(name: &str) -> bool` and use it in both), then in `main.rs`:
  `Mcp { #[command(subcommand)] action: Option<McpCmd> }` with
  `enum McpCmd { /// Runs one tool once and prints its JSON result. Call { tool: String, #[arg(long)] args: Option<String> } }`.
  Make sure an error exits 1 with the message on stderr and nothing on stdout (check how
  `main` turns an `anyhow` error into the exit code and keep that path).

- [ ] **Step 4: Run the tests** — same commands as Step 2. Expected: PASS.

- [ ] **Step 5: Docs.** `docs/cli.md` « Your agent »: row
  `steno mcp call <tool> [--args <JSON object>]` — runs one tool of the MCP server once and prints its JSON
  result (one line); same read-only rules; exit 1 and the message on stderr on error. README rows.

- [ ] **Step 6: Commit** — `git commit -m "CLI: run one MCP tool once (steno mcp call)"`

---

### Task 3: Core pieces: listening state and outside meeting title

**Files:**
- Modify: `crates/steno-core/src/db/runtime.rs` (`listen_state`, tests)
- Modify: `crates/steno-core/src/model/mod.rs` (`ListenState`)
- Modify: `crates/steno-core/src/inbound/text.rs` (`meeting_title_arg`, tests), `crates/steno-core/src/lib.rs` (re-export)
- Modify: `crates/steno-core/src/permissions.rs` (`app_shortcuts` becomes `pub`)
- Modify: `docs/contracts.md` §9 « Inputs and their contracts » (new row)

**Interfaces:**
- Produces:
  - `#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)] pub struct ListenState { pub listening: bool, pub app_running: bool }` in `steno_core::model`.
  - `impl Db { pub fn listen_state(&self) -> Result<ListenState> }`: `app_running = self.app_is_running()?`,
    `listening = app_running && self.live_meeting()?.is_some()` (confidential or not).
  - `pub const MAX_MEETING_TITLE_CHARS: usize = 200;` and
    `pub fn meeting_title_arg(s: &str) -> Result<Option<String>>` in `inbound/text.rs`, re-exported as
    `steno_core::meeting_title_arg` / `steno_core::MAX_MEETING_TITLE_CHARS`: `checked_line("title", s, 200)`,
    `None` when empty after cleaning.
  - `pub fn permissions::app_shortcuts(db: &Db) -> Option<AppShortcuts>` (visibility only).

- [ ] **Step 1: Write the failing tests** (in `runtime.rs` tests; insert meetings with the
  existing test helpers of `db`):

```rust
#[test]
fn listen_state_counts_a_confidential_live_meeting() {
    // live confidential meeting + db.beat_heartbeat(std::process::id())
    // → ListenState { listening: true, app_running: true }
}
#[test]
fn listen_state_ignores_a_live_meeting_without_the_app() {
    // live meeting, no heartbeat → { listening: false, app_running: false }
}
#[test]
fn listen_state_app_idle() {
    // heartbeat, no live meeting → { listening: false, app_running: true }
}
```

  And in `text.rs` tests:

```rust
#[test]
fn meeting_title_arg_is_one_bounded_line() {
    assert_eq!(meeting_title_arg("  Revue\nNova  ").unwrap(), Some("Revue Nova".into()));
    assert_eq!(meeting_title_arg("   ").unwrap(), None);
    assert!(meeting_title_arg(&"a".repeat(201)).is_err());
    assert_eq!(meeting_title_arg(&"a".repeat(200)).unwrap().map(|t| t.chars().count()), Some(200));
}
```

- [ ] **Step 2: Run them to see them fail** — `cargo test -p steno-core listen_state meeting_title_arg` → FAIL (not defined).

- [ ] **Step 3: Implement** the three items and the visibility change.

- [ ] **Step 4: Run the tests** — same command → PASS.

- [ ] **Step 5: Docs.** `docs/contracts.md` §9 table, row « Meeting title on the command line » —
  source: `steno listen start --title`, `steno-app --title=` — contract: one line (control
  characters and line breaks become spaces, trimmed), 200 characters at most (refused above),
  empty = no title; visible to other programs of the account as a process argument.

- [ ] **Step 6: Commit** — `git commit -m "Core: listening state and command-line meeting title"`

---

### Task 4: App desktop actions `--start [--title=<title>]` and `--stop`

**Files:**
- Modify: `app/src-tauri/src/shortcuts.rs` (`CliAction`, `cli_action`, `run_action`, tests, module doc)
- Modify: `app/src-tauri/src/lib.rs` only if `CliAction` losing `Copy` needs a `.clone()`
- Modify: `docs/contracts.md` §8, `README.md` / `README.fr.md` (where `steno-app --toggle` is listed)

**Interfaces:**
- Consumes: `steno_core::meeting_title_arg` (Task 3), `Core::start_meeting(Option<String>)`, `Core::stop_meeting()`, `Core::live_state()`.
- Produces: `#[derive(Debug, Clone, PartialEq, Eq)] enum CliAction { Toggle, Start { title: Option<String>, project_id: Option<i64> }, Stop, Aside, Note, Mark, Show }`.
  `cli_action` keeps "first action flag wins"; `--start` and `--stop` are action flags; the title
  is read from the first argument starting with `--title=` (anywhere after the program name),
  cleaned with `meeting_title_arg` (an invalid title → `None`, logged); the project from the first
  `--project=<i64>` (not an integer → `None`, logged); both only attached to `Start`.
  `run_action`: `Start` runs `core.start_meeting_in(title, false, project_id)` only when `core.live_state().meeting.is_none()`
  (an archived or deleted project makes it fail: notified through `actions::finish`),
  otherwise logs and does nothing; `Stop` stops only when a meeting is live, otherwise logs and
  does nothing. Failures go through `crate::actions::finish` like `toggle_listening`.

- [ ] **Step 1: Write the failing tests** in `shortcuts.rs` tests:

```rust
#[test]
fn start_and_stop_actions() {
    let a = |v: &[&str]| cli_action(&v.iter().map(|s| s.to_string()).collect::<Vec<_>>());
    let start = |title: Option<&str>, project_id: Option<i64>| Some(CliAction::Start { title: title.map(String::from), project_id });
    assert_eq!(a(&["steno-app", "--start"]), start(None, None));
    assert_eq!(a(&["steno-app", "--start", "--title=Revue Nova"]), start(Some("Revue Nova"), None));
    assert_eq!(a(&["steno-app", "--title=Revue Nova", "--start", "--project=7"]), start(Some("Revue Nova"), Some(7)));
    assert_eq!(a(&["steno-app", "--start", "--title=   ", "--project=sept"]), start(None, None));
    assert_eq!(a(&["steno-app", "--stop"]), Some(CliAction::Stop));
    assert_eq!(a(&["steno-app", "--title=Revue Nova", "--project=7"]), None, "a title or project alone is no action");
}

#[test]
fn title_is_never_an_action_or_a_file() {
    let a = |v: &[&str]| cli_action(&v.iter().map(|s| s.to_string()).collect::<Vec<_>>());
    assert_eq!(a(&["steno-app", "--start", "--title=--stop"]), Some(CliAction::Start { title: Some("--stop".into()), project_id: None }));
    // Even when `notes.steno` exists in the working folder: create it in a fresh temporary
    // folder (the app has no `tempfile`; do as `opened.rs`'s tests, a folder of its own removed
    // at the end), then:
    let args: Vec<String> = ["steno-app", "--start", "--title=notes.steno"].iter().map(|s| s.to_string()).collect();
    assert!(crate::opened::from_args(&args, &dir).is_empty());
}
```

- [ ] **Step 2: Run them to see them fail** — `cargo test -p steno-app start_and_stop_actions title_is_never` → FAIL (check the package name in `app/src-tauri/Cargo.toml`).

- [ ] **Step 3: Implement** as in Interfaces; update the module doc comment (it lists the actions).

- [ ] **Step 4: Run the tests** — `cargo test -p steno-app shortcuts` → PASS, then
  `CARGO_BUILD_WARNINGS=deny cargo clippy -p steno-app --all-targets -- -D warnings` → no warning.

- [ ] **Step 5: Docs.** `docs/contracts.md` §8: add `--start [--title=<title>] [--project=<id>]` (starts listening
  if nothing is being listened to; title as in §9; in that project, refused and notified when it
  is archived or gone) and `--stop` (stops if something is; no
  effect otherwise). README / README.fr.md: list them next to `--toggle`.

- [ ] **Step 6: Commit** — `git commit -m "App: explicit --start (with a title) and --stop desktop actions"`

---

### Task 5: `steno listen status | start [--title <title>] | stop`

**Files:**
- Create: `crates/steno-cli/src/listen.rs`
- Modify: `crates/steno-cli/src/main.rs` (`mod listen;`, `Cmd::Listen`, dispatch)
- Modify: `crates/steno-cli/tests/cli.rs` (integration tests)
- Modify: `docs/cli.md` (new « Listening » section), `README.md` / `README.fr.md` (CLI row)

**Interfaces:**
- Consumes: `Db::listen_state` / `ListenState`, `meeting_title_arg`, `permissions::app_shortcuts` (Task 3); app flags (Task 4).
- Produces, in `listen.rs`:
  - `pub(crate) enum Want { Start { title: Option<String>, project_id: Option<i64> }, Stop }`
  - `pub(crate) fn app_args(want: &Want) -> Vec<String>`: `["--start"]` (+ `"--title=<t>"`, + `"--project=<id>"`), or `["--stop"]`.
  - `pub(crate) fn resolve_project(projects: &[steno_core::model::ProjectSummary], arg: &str) -> Result<i64>`:
    `projects` = `db.list_projects(false)`; an integer that is the id of one of them wins, else the
    first whose name equals `arg` trimmed, case-insensitively; none → error
    « projet introuvable ou archivé : <arg> » / "project not found or archived: <arg>".
  - `pub(crate) fn unquote(command: &str) -> String`: inverse of the app's `shortcuts::quote`
    (`'a b'` → `a b`, `'it'\''s'` → `it's`, unquoted text unchanged).
  - `pub(crate) fn find_app(recorded: Option<&str>) -> Option<PathBuf>`: the recorded command
    (`app_shortcuts(db).command`, unquoted) if that file exists; else macOS
    `/Applications/Steno.app/Contents/MacOS/steno-app` then `~/Applications/Steno.app/Contents/MacOS/steno-app`;
    else `steno_core::paths::resolve_program("steno-app")`.
  - `pub(crate) struct Wait { pub timeout: Duration, pub poll: Duration }` (production: 15 s, 200 ms).
  - `pub(crate) enum Outcome { Done, AlreadyThere }` and
    `pub(crate) fn switch(want: &Want, state: &mut dyn FnMut() -> Result<ListenState>, launch: &mut dyn FnMut(&[String]) -> Result<()>, wait: &Wait) -> Result<Outcome>`:
    1. `state()`: `app_running == false` → error « Sténo n'est pas ouvert : ouvrez-le pour démarrer ou arrêter l'écoute. » / "Sténo is not open: open it to start or stop listening." — `launch` not called.
    2. Already in the wanted state → `Ok(AlreadyThere)`, `launch` not called.
    3. `launch(&app_args(want))`, then poll `state()` every `wait.poll` until the wanted state → `Ok(Done)`;
       past `wait.timeout` → error « Sténo n'a pas démarré l'écoute (voir sa notification). » /
       « … n'a pas arrêté l'écoute … » (and English).
  - CLI: `steno listen status` prints `{"listening":…,"app_running":…}` (one JSON line);
    `start` / `stop` print nothing on stdout, exit 0 on `Done` and on `AlreadyThere` (a message on
    stderr for the latter), exit 1 with the message on stderr on error. `--title` goes through
    `meeting_title_arg` and `--project` through `resolve_project` **before** anything else
    (refused → exit 1, app not called). The launch runs the app
    with `steno_core::paths::command(path)` and the args, waits for it to exit (the second
    instance hands over and exits), and fails if it cannot be started or `find_app` finds nothing
    (« Application Sténo introuvable » / "Sténo app not found").

- [ ] **Step 1: Write the failing unit tests** in `listen.rs` (`#[cfg(test)]`, fast `Wait { timeout: 50 ms, poll: 5 ms }`):

```rust
#[test] fn start_refuses_without_the_app()            // state {false,false} → Err, launch never called
#[test] fn start_when_already_listening_does_nothing()  // state {true,true} → AlreadyThere, launch never called
#[test] fn stop_when_idle_does_nothing()                // state {false,true}, Stop → AlreadyThere
#[test] fn start_passes_the_title_and_waits()           // state flips to listening after launch → Done; launch got ["--start", "--title=Revue Nova", "--project=7"]
#[test] fn resolve_project_by_id_or_name()              // projects {7 "Atlas", 42 "Nova", 9 "42"}: "7" → 7, "nova" → 42, " Atlas " → 7, "42" → 42 (id wins), "Tarifs" → Err; build the summaries with `..` from a helper
#[test] fn start_times_out_when_nothing_changes()       // launch Ok, state stays idle → Err after timeout
#[test] fn unquote_reverses_the_app_quoting()           // "'/opt/My Apps/steno-app'" → "/opt/My Apps/steno-app"; "'/x/it'\\''s/steno-app'" → "/x/it's/steno-app"; "/usr/bin/steno-app" unchanged
```

- [ ] **Step 2: Run them to see them fail** — `cargo test -p steno-cli listen` → FAIL.

- [ ] **Step 3: Implement** `listen.rs` and the `Cmd::Listen { #[command(subcommand)] action: ListenCmd }`
  subcommand (`Status`, `Start { #[arg(long)] title: Option<String>, #[arg(long)] project: Option<String> }`, `Stop`), opening the
  database with `Db::open_read_only` (same "database not found" refusal as `steno mcp`).

- [ ] **Step 4: Write the integration tests** in `cli.rs` (no app runs in tests):

```rust
#[test]
fn listen_without_the_app() {
    let h = home();
    let out = steno(&h).args(["listen", "status"]).output().unwrap();
    assert!(out.status.success());
    assert_eq!(serde_json::from_slice::<serde_json::Value>(&out.stdout).unwrap(), serde_json::json!({"listening": false, "app_running": false}));
    let out = steno(&h).args(["listen", "start", "--title", "Revue Nova"]).output().unwrap();
    assert_eq!(out.status.code(), Some(1));
    assert!(out.stdout.is_empty());
    assert!(String::from_utf8_lossy(&out.stderr).contains("pas ouvert"));
}

#[test]
fn listen_start_refuses_an_over_long_title_or_an_unknown_project() {
    let h = home();
    let out = steno(&h).args(["listen", "start", "--title", &"a".repeat(201)]).output().unwrap();
    assert_eq!(out.status.code(), Some(1));
    let out = steno(&h).args(["listen", "start", "--project", "Atlas"]).output().unwrap();
    assert_eq!(out.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&out.stderr).contains("projet introuvable"));
}
```

- [ ] **Step 5: Run them** — `cargo test -p steno-cli --test cli listen` → PASS.

- [ ] **Step 6: Docs.** `docs/cli.md`: section « Listening » with the three commands, the JSON of
  `status`, the exit codes, "never launches the app", the 15 s wait, and that the title is visible
  to other programs as a process argument. README rows.

- [ ] **Step 7: Commit** — `git commit -m "CLI: steno listen status, start (with a title) and stop"`

---

### Task 6: Whole-branch checks, manual run, pull request

- [ ] **Step 1:** Run the `prepare-pr` skill's checks for the touched areas, at least:
  `cargo test --workspace` (after `make sidecar-placeholder` and an `app/ui/dist`, see `make test-rust`),
  `CARGO_BUILD_WARNINGS=deny cargo clippy --workspace --all-targets -- -D warnings`,
  `RUSTDOCFLAGS="-D warnings" cargo doc --workspace --no-deps`. Expected: all green.
- [ ] **Step 2: Manual run on macOS** with the branch's app installed or `tauri dev`, on made-up
  meetings: `steno mcp call list_projects`, `steno listen status` (idle),
  `steno listen start --title "Revue Nova" --project "<a made-up project>"` → listening
  starts with that title, in that project, `status` → listening, `start` again → "already", `stop` → the
  after-stop window of D-003 appears, `status` idle; quit the app → `start` says "not open".
  `steno mcp call list_meetings` and `steno mcp call get_transcript --args '{"id":"…"}'`.
  Report anything that differs (single-instance forwarding on macOS is the main unknown).
- [ ] **Step 3:** Diff review for real names, keys, paths (rule 1); `docs/HANDOFF.md` CLI line
  gains `listen`.
- [ ] **Step 4:** Push the branch and open the PR, title
  « CLI: start, stop and check listening, list meetings and call MCP tools from scripts »,
  description: what, why (CadencR tab, spec link not needed: summarize), how tested, the note
  that any local program could already toggle listening with `steno-app --toggle`. Ask the
  maintainer before pushing if not already authorized.
