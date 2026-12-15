# Sténo tab for CadencR: design

Date: 2026-12-15. Status: approved approach (A); this document awaits the maintainer's review.

## Intent

CadencR (github.com/merkr-software/CadencR, Apache-2.0) is a local desktop workspace that drives
coding agents (Claude Code, Codex, OpenCode). Its marketplace accepts third-party "custom tabs".
A Sténo tab lets someone working in CadencR, without switching to Sténo:

- see their recent meetings, search them, read a meeting's summary and transcript;
- start listening (with an optional meeting title and an optional Sténo project the meeting
  joins) and stop it;
- hand a meeting to the agent of the current conversation to "go further" on the summary
  (link it to the code, draft follow-ups…), the agent reading the meeting through Sténo's
  existing read-only MCP server.

## Goals

- A tab published on the CadencR marketplace under our own publisher, from a public repository
  under the GetSteno organization.
- Same privacy as `steno mcp`: confidential meetings and projects never appear in the tab, private
  sentences (asides) and echoes never appear in a transcript.
- French and English, like Sténo.

## Non-goals

- Starting an agent session or sending a prompt from Sténo or from the tab. CadencR does not allow
  it today (tabs only observe sessions; no CLI, URL scheme or API to send a prompt). Asking
  CadencR for it is postponed by the maintainer.
- Automatic hand-off at the end of a meeting.
- Choosing "in person" mode or confidentiality when starting from the tab (Sténo's own window does
  that). Moving an existing meeting to another project from the tab (a write; Sténo's window does
  it).
- Windows: CadencR does not run there.
- Editing anything in Sténo from the tab (notes, titles, actions).

## Anti-goals (a failure even if it works)

- A confidential meeting, its title, or the fact that the meeting being listened to is
  confidential, visible in the tab. (That *something* is being listened to is shown, see
  `listen status`.)
- Listening that starts or stops without a click from the user in the tab (Sténo rule 4).
- The tab reading Sténo's SQLite database directly or depending on its internal schema.
- Real names, companies or meetings in the repository, screenshots or marketplace listing
  (both repositories are public).

## Constraints found

CadencR tabs (read from its `docs/CUSTOM_TABS.md`, `docs/CUSTOM_TABS_GUIDE.md`,
`packages/service/src/domain/plugin_tabs/exec.rs`, on 2026-12-15):

- A tab is a web page with CSP `connect-src 'none'`; at the `commands` access level it can run
  programs declared in `tab.json` (`commands[{program, reasoning}]`): bare names looked up on the
  user's login-shell `PATH`, arbitrary arguments, no shell, no stdin, no environment variables,
  timeout up to 120 s, 1 MiB per output stream, 4 at once. The result comes once, at exit.
  Shells, interpreters and `open` are refused. The user grants it with an "I trust this code" tick.
- No clipboard (permissions denied), no way to insert text into the conversation's composer.
- A tab instance lives in one conversation and knows its project and feature
  (`client.context`). No locale in the SDK: `navigator.language` only.
- Platforms: macOS (Apple Silicon, Intel), Linux x86-64 (alpha).
- Publishing: PR to `merkr-software/cadencr-registry` with package and submission JSON pointing at
  a tagged GitHub release of our repository; CadencR maintainers review, mirror and sign.
  Required: `name`, `description`, `license`, GitHub `repository`, exact semver; icon and up to
  8 gallery images optional, as release assets.
- Styling: `@cadencr/tab-kit` (Apache-2.0), tab SDK `@cadencr/tab-sdk` (Apache-2.0).

Sténo (this repository's `main`, 1.1.1):

- `steno mcp` (stdio, read-only database) already hides confidential meetings and projects and
  private sentences, but has no "recent meetings" listing (`search_meetings` needs a query) and no
  listening state.
- `steno meetings` prints text and lists confidential meetings (marked 🔒).
- `steno-app --toggle` toggles listening blindly; on macOS `steno-app` is inside `Steno.app`, not
  on `PATH`.

## Approaches

- **A. Web-only tab (`commands` level) plus a small Sténo PR. Chosen by the maintainer.** No
  binary to build, sign or ship per platform; lighter CadencR review; the new Sténo commands also
  serve scripts and other tools. Cost: `steno` must be on the login-shell `PATH`, and any local
  program can call `steno listen start` (already true today of `steno-app --toggle`).
- B. Tab with a native Rust backend and no Sténo change. Rejected: listing meetings and reading the
  listening state would mean reading Sténo's internal SQLite schema (breaks on migrations,
  confidentiality filtering redone outside the core), plus binaries for three platforms and the
  heaviest review.
- C. Native backend and the Sténo PR. Rejected: the costs of both, nothing more than A.

## Design

Two deliverables, in this order: the Sténo PR, then the tab (which needs a Sténo release
containing the PR).

### 1. Sténo PR (repository GetSteno/Steno)

**a. MCP tool `list_meetings`** (read-only, added to `steno mcp`): recent meetings, most recent
first, live and ended ones only (planned calendar meetings are left out: their `started_at` is in
the future and would top the list), confidential ones left out before the page is cut (as the
other list tools do), paged with
`offset` / `limit` / `next_offset`. Optional filters `project`, `from`, `to`. Each item: id,
title, `started_at`, `ended_at`, status, project, tags, whether a summary exists. Useful to every
agent too, not only the tab. Additive change to a stable interface (`docs/contracts.md`,
Compatibility).

**b. `steno mcp call <tool> [--args <JSON object>]`**: runs one tool of the MCP server once and
prints its result (the JSON the tool would return) on stdout; exit status non-zero with the
message on stderr when the tool reports an error. Same read-only database, same code path, same
confidentiality rules as the stdio server: the tab reads everything (`list_meetings`,
`search_meetings`, `get_meeting`, `get_report`, `get_transcript` by pages) through it, so what an
outside program may read stays defined in one place. Arguments go through the same bounds as
`tools/call`.

**c. `steno listen status | start [--title <title>] [--project <id or name>] | stop`**:

- `status` prints `{"listening": bool, "app_running": bool}`. `listening` is true when a meeting is
  being listened to, confidential or not; no title, id or other detail. Opens the database
  read-only (never takes the heartbeat).
- `start` and `stop` pass the action to the running desktop app through a second instance
  (`tauri-plugin-single-instance`, like the existing desktop actions, `docs/contracts.md` §8), and
  wait for that instance to exit. They **do not launch the app** when it is not running: they exit
  non-zero with a message, and the tab says "Ouvrez Sténo". Reason: CadencR kills the whole process
  group of a tab command as soon as it exits and puts a CPU-time limit on it
  (`process_policy.rs`, `cleanup_after_exit`), so an app started from there would die or be
  limited, and Linux has no launcher outside the process tree that is always there.
  `start` while already listening and `stop` while not
  listening do nothing and exit 0 with a message on stderr. `stop` behaves exactly like stopping
  from the menu bar (the window after a stop, D-003). The new app actions are explicit
  `--start [--title <title>]` and `--stop` (next to `--toggle`).
- The title is optional; when absent, Sténo names the meeting as it does today. It is outside data:
  one line, trimmed, bounded (same bound as other meeting titles), validated in
  `steno-core/src/inbound/` with a contract in `docs/contracts.md` §9. It is passed as a process
  argument, so other programs of the account can see it (`ps`); acceptable for a title, said in the
  docs.
- The project is optional: an id or a name (case-insensitive), resolved by the CLI among the
  projects that are not archived (unknown or archived: refused, exit 1); the app gets the id
  (`--project=<id>`) and starts with `start_meeting_in`, so the meeting joins the project from the
  first sentence (its language reaches the recognizer). Projects to choose from come from the
  existing MCP tool `list_projects` (through `steno mcp call`), which already leaves out
  confidential and, by default, archived projects. A user typing the command may name one of
  their confidential projects; the meeting then becomes confidential, as in Sténo's window.

Docs in the same PR: `docs/contracts.md` (MCP tool, §8 actions, §9 input), `docs/cli.md`,
`README.md` and `README.fr.md`, the Sténo skill if it lists the tools (`agent/skills/steno/`).
Messages through `tr(fr, en)`. Tests: MCP tool (confidential meetings never listed, paging),
`mcp call` (same answer as `tools/call`, errors), `listen status` (confidential live meeting →
`listening: true` and nothing else), argument parsing of `--start --title`, title bounds.

### 2. The tab (new public repository, GetSteno/steno-cadencr)

Manifest: `kind: "tab"`, id `steno`, publisher `getsteno`, access level `commands`, one command
`steno` with its reasoning, no network origins, no backend, no scopes beyond what the screens below
need (none expected). License MIT, like Sténo.

What the user sees, in the tab of a conversation:

```
┌ Sténo ─────────────────────────────── ● Écoute en cours ┐
│ Titre de la réunion : [ Point d'équipe Atlas        ]   │
│ Projet Sténo :        [ Atlas                     ▾ ]   │
│                      [ Démarrer ]   ou   [ Arrêter ]    │
├──────────────────────────────────────────────────────────┤
│ 🔍 Rechercher…                                          │
│ 15/12 10:30  Point d'équipe Atlas        compte rendu   │
│ 14/12 16:00  Atelier tarifs              compte rendu   │
│ 12/12 09:15  Rétro sprint 42             —              │
└──────────────────────────────────────────────────────────┘
```

- **Listening bar**: state from `steno listen status`, refreshed every 5 s while the tab is
  visible. Not listening: a title field (empty by default, placeholder suggesting the
  conversation's feature name), a "Projet Sténo" menu (« Aucun projet » first, then
  `list_projects`) and "Démarrer"; listening: "Arrêter". The project chosen is remembered for
  the CadencR project the tab is open in (the tab's per-project `storage`), so the next meeting
  started from that CadencR project proposes the same Sténo project. The button runs
  `steno listen start [--title …] [--project <id>]` or `stop`, then refreshes the state. A
  remembered project that is no longer listed (archived, deleted, made confidential) falls back
  to « Aucun projet ». When `app_running` is
  false, the bar says "Ouvrez Sténo pour démarrer l'écoute" and the button is disabled.
- **Meetings list**: `list_meetings` through `steno mcp call`, search through `search_meetings`.
  Clicking a meeting opens it: title, date, participants, decisions and actions (`get_meeting`),
  summary rendered from markdown (`get_report`), transcript (`get_transcript`, pages fetched as the
  user scrolls).
- **"Aller plus loin avec l'agent"** on a meeting: a selectable box with a ready-to-copy request,
  in the interface language, for example: "Avec le serveur MCP steno, lis le compte rendu et la
  transcription de la réunion « Point d'équipe Atlas » (id …) et approfondis-le pour ce projet :
  ce qui touche le code, les questions ouvertes, les prochaines étapes." A hint says to copy it
  with ⌘C / Ctrl+C and paste it in the conversation.
- **Errors**: `steno` not found → a notice with the install link and "add `~/.local/bin` to your
  PATH"; Sténo older than the needed version → "update Sténo"; the agent may lack the `steno` MCP
  server → hint `steno skill install` next to the hand-off box.
- **Language**: French when `navigator.language` starts with `fr`, English otherwise.
- **Look**: `@cadencr/tab-kit` tokens, no hardcoded colors.

Testing: unit tests with `@cadencr/tab-sdk/testing` (`createTestHost`) and a fake `steno` answering
recorded JSON (made-up meetings); `cadencr plugin validate <folder> --kind tab`; a manual run in
CadencR on macOS against a real Sténo with made-up meetings.

Publishing: tagged GitHub release with the built tab, icon and a few screenshots on made-up data,
then a PR to `merkr-software/cadencr-registry`.

## Calls made by the designer (to check)

- Reading goes through a one-shot `steno mcp call` plus a new `list_meetings` tool instead of the
  `steno meetings --json` announced earlier: one place defines what may leave Sténo.
- `listen status` says `listening: true` for a confidential meeting too, without any detail: the
  tab must never show "Démarrer" while a confidential meeting is being listened to. "Arrêter"
  stops it like the menu bar would.
- The tab does not launch Sténo: start and stop need the app open (CadencR kills a command's
  process group when it exits).
- `list_meetings` lists live and ended meetings, not planned ones.
- Starting from the tab takes a title and a project (requested by the maintainer); "in person"
  and confidentiality stay in Sténo. The project menu is remembered per CadencR project.
- Publisher `getsteno`, repository GetSteno/steno-cadencr, MIT license.
- Listening state polled every 5 s while the tab is visible.

## Left to the builder

- Exact JSON shape of `list_meetings` items and of `mcp call` errors, within the existing MCP
  conventions.
- How the CLI finds the app for `start` / `stop` (the app records its command line,
  `permissions::app_shortcuts`; fallback to the usual install paths).
- The tab's framework (the CadencR examples use Vite + React or plain TypeScript) and its layout
  details.
- Wording of the hand-off request and of the notices (French reviewed by the maintainer).
