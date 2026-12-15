# Sténo tab for CadencR: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a CadencR custom tab, at the `commands` level, that does three things through the local `steno` CLI:
- show, search and read Sténo meetings;
- start listening (with a title and a Sténo project) and stop it;
- offer a ready-to-copy request so the conversation's agent can go further on a meeting.

**Architecture:** The tab is a web page (Vite, React, TypeScript) served by CadencR.
- It reaches Sténo only through one declared program, `steno`, run with `client.exec.run`. A single module, `src/steno.ts`, builds the arguments, parses the JSON, and turns failures into four kinds.
- The screens are React components on top of that module. Their state is kept in small hooks.
- Pure helpers (language, hand-off request, remembered project) carry no React and no SDK code.

**Tech Stack:**
- Node 26, npm, TypeScript (strict), Vite with `@vitejs/plugin-react` and `@tailwindcss/vite`.
- `@cadencr/tab-sdk` `^0.2.1` and `@cadencr/tab-kit` `^0.1.4`, both on npm, Apache-2.0.
- `react-markdown` for the summary.
- Tests: Vitest with happy-dom, `@testing-library/react`, and `@cadencr/tab-sdk/testing` (`createTestHost`).
- The CadencR CLI, pinned in CI, for `cadencr plugin validate` and `cadencr registry pack-tab`.

**Spec:** `docs/superpowers/specs/2026-12-15-steno-cadencr-tab-design.md` (section "2. The tab"). This plan needs the Sténo commands of GetSteno/Steno PR #1078: `steno mcp call`, the MCP tool `list_meetings`, and `steno listen status|start|stop`.

## Global Constraints

- **Public repository.** The tab repository will be public (GetSteno/steno-cadencr), so it holds no real data. Fixtures, tests, screenshots and the README use a made-up world: meetings « Point d'équipe Atlas », « Atelier tarifs », « Rétro sprint 42 »; projects « Atlas » and « Tarifs 2027 »; people « Inès », « Malo ». No personal paths, no keys, no tokens.
- **Read only, except for listening.** The tab never writes to Sténo. Its only actions with an effect are `steno listen start` and `steno listen stop`, each run on a click in the tab. Nothing runs them on a timer, on load or on a context change (Sténo rule 4).
- **No direct database access.** The tab never reads Sténo's database or files: everything goes through `steno` subcommands.
- **Confidentiality.** The tab never shows anything that `steno mcp call` or `steno listen status` did not print. It adds no detail about a meeting being listened to.
- **`tab.json`.** The manifest is validated with `deny_unknown_fields`, so it contains only these fields:
  - `schema_version`: `1`;
  - `kind`: `"tab"`;
  - `id`: `"steno"`;
  - `name`: `"Sténo"`;
  - `version`: `"0.1.0"`;
  - `api_version`: `1`;
  - `entry`: `"dist/index.html"`;
  - `description`;
  - `icon`: `"icon.svg"`, at most 32 KiB;
  - `tab`: `{ "label": "Sténo" }`;
  - `permissions`: `[]`;
  - `commands`: one entry with `program` `"steno"` and its `reasoning`.

  There is no `publisher` field, no `network` and no `backend`. The publisher `getsteno` only appears in the registry metadata (Task 6).
- **Exact `reasoning`:** `"Reads your Sténo meetings (summaries, transcripts, projects) and starts or stops listening when you click Start or Stop. Runs only the local steno command, which keeps confidential meetings out."`
- **Command limits** (CadencR `exec.rs`):
  - at most 4 commands run at once per tab, so the tab itself caps them at **3**;
  - each output stream is limited to 1 MiB;
  - the timeout can be set from 1 to 120,000 ms.

  Timeouts the tab uses: **30,000 ms** for `listen start` and `listen stop` (Sténo waits up to 15 s for the app to confirm); **20,000 ms** for every other call.
- **Page sizes:** `list_meetings` `limit` **50**; `get_transcript` `limit` **200**. These keep each answer well under 1 MiB.
- **Polling.** The listening state is refreshed every **5,000 ms**, only while `client.visible` is true. It is refreshed at once when the tab becomes visible again.
- **Language.** French when `navigator.language` starts with `fr` (case-insensitive), English otherwise. French is the source text: every string lives in `src/i18n.ts` with both languages.
- **Look.** Only `@cadencr/tab-kit` components and its Tailwind utilities mapped to `--cadencr-*` variables. No hard-coded colours.
- **`vite.config.ts`.** It must set `base: "./"`, because the tab is served from `cadencr-tab://steno/`.
- **License.** MIT (`LICENSE`, copyright "The Sténo authors").
- **Language of the repository.** Code, comments, test names, commit messages and docs are in English. The README has an English and a French version.
- **Git.**
  - Work on branch `first-version` in a worktree `~/projects/steno-cadencr-tab`, created from `main` of `~/projects/steno-cadencr`.
  - Commits are signed.
  - Nothing is pushed and no GitHub repository is created without the maintainer's go-ahead.

## Review Focus

1. **A click while a request is still running.** Clicking Start (or Stop) twice quickly, or while the 5 s poll is in flight, must run the command once. The button is disabled from the click until the state has been read again. Task 3 tests this (`start_runs_once_on_double_click`).
2. **The tab hits CadencR's concurrency limit.** A poll, a search, a transcript page and a click can happen together. More than 3 commands at once must queue, never fail with `PLUGIN_EXEC_BUSY`. Task 1 tests this (`at_most_three_commands_run_at_once`).
3. **A remembered project that is gone.** The saved project id may have been archived, deleted or made confidential, so it is no longer in `list_projects`. The menu then shows « Aucun projet » and `--project` is not passed. Task 3 tests this (`forgotten_project_falls_back_to_none`).
4. **An older Sténo, or none at all.**
   - Sténo 1.1.1 answers `steno listen status` with clap's `unrecognized subcommand` and `steno mcp call` with `unexpected argument`. Both must show "update Sténo", not a raw error.
   - A missing `steno` program must show the install notice.

   Task 1 tests the classification (`outdated_steno_is_recognized`, `missing_steno_is_recognized`). Task 6 tests the notices.
5. **Text from meetings shown as text.** A title, snippet, transcript sentence or summary may contain HTML or markdown links. The summary goes through `react-markdown` with `skipHtml`; everything else is rendered as React text, never with `dangerouslySetInnerHTML`. Task 5 tests this (`report_html_is_not_rendered`).

---

## File structure

```
tab.json                 manifest (Global Constraints)
icon.svg                 tab icon
index.html               Vite entry, loads src/main.tsx
package.json, package-lock.json, tsconfig.json, vite.config.ts, vitest.config.ts
LICENSE, README.md, README.fr.md, .gitignore (node_modules, dist, *.tar.gz)
src/main.tsx             connect(), renders <App/>
src/App.tsx              layout: notices, listening bar, list or meeting view
src/steno.ts             the only code that runs `steno`: args, timeouts, queue, JSON, failures
src/types.ts             JSON shapes printed by steno
src/i18n.ts              lang(), t(), all strings FR/EN
src/handoff.ts           handoffRequest(): the copyable request
src/projectChoice.ts     storage key and resolution of the remembered project
src/useListening.ts      hook: status polling, start, stop
src/ListeningBar.tsx
src/MeetingList.tsx      recent meetings, search
src/MeetingView.tsx      detail, summary, transcript pages, hand-off box
src/Notice.tsx           steno missing / outdated / generic error
src/styles.css           tailwind + tab-kit preset
test/fakeSteno.ts        createTestHost() + exec.run handler answering from fixtures
test/fixtures/*.json     made-up answers copied from the shapes below
.github/workflows/ci.yml        typecheck, tests, build, cadencr plugin validate
.github/workflows/release.yml   on tag: build, pack-tab, release assets
registry/                templates for the cadencr-registry PR (Task 6)
```

### JSON printed by `steno` (checked on Sténo PR #1078, made-up data)

```jsonc
// steno listen status
{"listening":false,"app_running":true}
// steno mcp call list_meetings --args '{"limit":50,"offset":0}'
{"meetings":[{"id":"2026-12-15-1030-point-atlas","title":"Point d'équipe Atlas","started_at":"2026-12-15T10:30:00+01:00",
  "ended_at":"2026-12-15T11:00:00+01:00","status":"done","project_id":1,"tags":[],"has_report":true}],"next_offset":null}
// steno mcp call list_projects
{"projects":[{"id":1,"name":"Atlas","archived":false,"context":"","meeting_count":3,"open_actions":1,
  "last_meeting_at":"2026-12-15T10:30:00+01:00","next_meeting_at":null}]}
// steno mcp call search_meetings --args '{"query":"tarifs"}'
{"meetings":[{"id":"…","title":"Atelier tarifs","started_at":"…","snippet":"…les tarifs 2027…","tags":[]}],"hits":[…]}
// steno mcp call get_meeting --args '{"id":"…"}'   (other keys ignored by the tab)
{"meeting":{"id":"…","title":"…","started_at":"…","ended_at":"…","status":"done","project_id":1},
 "speakers":[{"label":"Eux","display_name":"Inès"}],
 "decisions":[{"id":1,"text":"…"}],
 "actions":[{"id":1,"owner":"Malo","text":"…","due":"vendredi","status":"open"}]}
// steno mcp call get_report --args '{"id":"…"}'
{"id":"…","version":1,"correlated":false,"markdown":"# …"}      // or {"id":"…","markdown":null,"message":"pas encore de compte rendu"}
// steno mcp call get_transcript --args '{"id":"…","offset":0,"limit":200}'
{"id":"…","segments":[{"speaker":"Eux","text":"…","ts":"…"}],"next_offset":200,"total":485}
```

Errors: exit status 1, nothing on stdout, and stderr `Erreur : <message>` or `Error: <message>`, depending on Sténo's language. An unknown subcommand on an older Sténo comes from clap: exit 2, with stderr containing `unrecognized subcommand` or `unexpected argument`.

---

### Task 1: Project skeleton, manifest and the `steno` command layer

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.tsx` (renders a placeholder `<App/>` for now), `src/App.tsx` (placeholder), `src/styles.css`, `tab.json`, `LICENSE`, `.gitignore`, `src/types.ts`, `src/steno.ts`, `test/fakeSteno.ts`, `test/fixtures/` (all six shapes above, made-up)
- Test: `src/steno.test.ts`

**Interfaces:**
- Produces, in `src/types.ts`: `ListenState`, `MeetingItem`, `MeetingPage`, `Project`, `ProjectList`, `SearchResult`, `SearchMeeting`, `MeetingDetail`, `Report`, `TranscriptSegment`, `TranscriptPage`. Fields are exactly those of the JSON above; nullable ones are `| null` (`ended_at`, `project_id`, `display_name`, `due`, `markdown`, `next_offset`).
- Produces, in `src/steno.ts`:
  ```ts
  type StenoFailure =
    | { kind: "missing" }                      // CadencrError code PLUGIN_EXEC_NOT_FOUND
    | { kind: "outdated" }                     // exit ≠ 0 and stderr matches /unrecognized subcommand|unexpected argument/
    | { kind: "failed"; message: string }      // any other exit ≠ 0, or stdout that is not JSON
    | { kind: "host"; code: string; message: string }; // any other CadencrError (timeout, denied…)
  class StenoError extends Error { readonly failure: StenoFailure }
  interface ExecLike { exec: { run(program: string, args?: string[], o?: { timeoutMs?: number }): Promise<{ exitCode: number | null; success: boolean; stdout: string; stderr: string }> } }
  function createSteno(client: ExecLike, opts?: { maxConcurrent?: number }): Steno; // maxConcurrent default 3
  interface Steno {
    listenStatus(): Promise<ListenState>;                          // ["listen","status"], 20 s
    listenStart(o: { title?: string; projectId?: number }): Promise<void>; // 30 s
    listenStop(): Promise<void>;                                   // ["listen","stop"], 30 s
    call<T>(tool: string, args?: Record<string, unknown>): Promise<T>; // ["mcp","call",tool,"--args",JSON], 20 s
  }
  ```
- Produces, in `test/fakeSteno.ts`: `fakeSteno(routes: Record<string, (args: string[]) => {exitCode: number; stdout?: string; stderr?: string} | Error>, opts?)`. It returns `{ host, client, calls: string[][] }`, built on `createTestHost()` and `connect({ transport: host.transport })`. A route key is the first two arguments joined by a space (`"listen status"`) or `"mcp call <tool>"`.

- [ ] **Step 1: Scaffold.**
  - `npm init`; then add the dependencies from the Tech Stack.
  - Scripts:
    - `"build": "tsc --noEmit && vite build"`;
    - `"test": "vitest run"`;
    - `"typecheck": "tsc --noEmit"`;
    - `"validate": "cadencr plugin validate . --kind tab"`.
  - `vite.config.ts` uses `base: "./"`, `outDir: "dist"` and `emptyOutDir: true`.
  - `vitest.config.ts` uses the `happy-dom` environment.
  - `src/styles.css` contains `@import "tailwindcss"; @import "@cadencr/tab-kit/preset.css";`.
  - Write `tab.json` as in Global Constraints.
- [ ] **Step 2: Write failing tests in `src/steno.test.ts`.**
  - `start_passes_title_and_project`: `listenStart({ title: "Point d'équipe Atlas", projectId: 1 })` runs `steno` with `["listen","start","--title","Point d'équipe Atlas","--project","1"]` and `timeoutMs` 30000.
  - `start_omits_blank_title_and_absent_project`: `listenStart({ title: "   " })` runs `["listen","start"]`.
  - `title_starting_with_dash_is_passed_as_is`: the title `"-1 jour"` is passed as is after `--title`.
  - `call_passes_args_as_json`: `call("list_meetings", { limit: 50, offset: 0 })` runs `["mcp","call","list_meetings","--args",'{"limit":50,"offset":0}']` with `timeoutMs` 20000. `call("list_projects")` runs no `--args`.
  - `status_parses_json`: the fixture gives `{ listening: false, app_running: true }`.
  - `failed_strips_error_prefix`: exit 1 with stderr `"Erreur : réunion introuvable\n"` gives the failure `{ kind: "failed", message: "réunion introuvable" }`. The same holds for `"Error: "`.
  - `outdated_steno_is_recognized`: exit 2 with stderr `error: unrecognized subcommand 'listen'` gives `outdated`. The same holds for `error: unexpected argument 'call' found`.
  - `missing_steno_is_recognized`: when the handler throws `CadencrError("PLUGIN_EXEC_NOT_FOUND")`, the failure is `missing`.
  - `non_json_stdout_is_failed`: stdout `"oops"` with exit 0 gives `failed`.
  - `at_most_three_commands_run_at_once`:
    - fire 5 `call`s whose handler resolves only when released;
    - assert that at most 3 handlers are pending at any time;
    - release them all and assert that all 5 resolve.
- [ ] **Step 3: Run `npm test` and check the tests fail** because `createSteno` does not exist.
- [ ] **Step 4: Implement `src/types.ts`, `src/steno.ts` and `test/fakeSteno.ts`.**
  - The queue is a counter plus a FIFO of resolvers.
  - Strip the error prefix with `/^(Erreur|Error)\s*:\s*/`.
  - Trim stdout before calling `JSON.parse`.
- [ ] **Step 5: Run `npm test && npm run typecheck && npm run build`.** All of them must pass, and `dist/index.html` must exist.
- [ ] **Step 6: Commit** with the message `Tab skeleton, manifest and the steno command layer`.

### Task 2: Language, strings and the hand-off request

**Files:**
- Create: `src/i18n.ts`, `src/handoff.ts`
- Test: `src/i18n.test.ts`, `src/handoff.test.ts`

**Interfaces:**
- Produces:
  - `type Lang = "fr" | "en"`;
  - `lang(navigatorLanguage?: string): Lang`;
  - `t(l: Lang, fr: keyof typeof STRINGS): string`, where `STRINGS` is a `Record<frenchText, englishText>`;
  - `handoffRequest(l: Lang, m: { id: string; title: string }): string`.

- [ ] **Step 1: Write failing tests.**
  - `lang("fr-FR")` and `lang("FR")` return `"fr"`; `lang("en-US")`, `lang("de")` and `lang(undefined)` return `"en"`.
  - Every key of `STRINGS` has a non-empty English value.
  - `handoffRequest` returns exactly these texts for `{ id: "2026-12-15-1030-point-atlas", title: "Point d'équipe Atlas" }`:
    - French: `Avec le serveur MCP steno, lis le compte rendu et la transcription de la réunion « Point d'équipe Atlas » (id 2026-12-15-1030-point-atlas) et approfondis-le pour ce projet : ce qui touche le code, les questions ouvertes, les prochaines étapes.`
    - English: `Using the steno MCP server, read the summary and the transcript of the meeting "Point d'équipe Atlas" (id 2026-12-15-1030-point-atlas) and go further on it for this project: what touches the code, the open questions, the next steps.`
  - `handoff_title_on_one_line`: a title containing `\n` comes out on one line, with the line breaks replaced by spaces.
- [ ] **Step 2: Run `npm test` and check the new tests fail.**
- [ ] **Step 3: Implement.** `STRINGS` holds the texts below, French → English. Later tasks add no string outside this table.
  - « Écoute en cours » → "Listening"
  - « Pas d'écoute » → "Not listening"
  - « Titre de la réunion » → "Meeting title"
  - « Projet Sténo » → "Sténo project"
  - « Aucun projet » → "No project"
  - « Démarrer » → "Start"
  - « Arrêter » → "Stop"
  - « Ouvrez Sténo pour démarrer l'écoute » → "Open Sténo to start listening"
  - « Rechercher… » → "Search…"
  - « compte rendu » → "summary"
  - « Aucune réunion » → "No meetings"
  - « Afficher plus » → "Show more"
  - « Retour » → "Back"
  - « Participants » → "Participants"
  - « Décisions » → "Decisions"
  - « Actions » → "Actions"
  - « Compte rendu » → "Summary"
  - « Pas encore de compte rendu » → "No summary yet"
  - « Transcription » → "Transcript"
  - « Afficher la suite » → "Show more of the transcript"
  - « Aller plus loin avec l'agent » → "Go further with the agent"
  - « Copiez cette demande (⌘C ou Ctrl+C) et collez-la dans la conversation. » → "Copy this request (⌘C or Ctrl+C) and paste it in the conversation."
  - « Si l'agent ne connaît pas Sténo : `steno skill install` dans un terminal. » → "If the agent does not know Sténo: `steno skill install` in a terminal."
  - « Sténo est introuvable » → "Sténo was not found"
  - « Installez Sténo, puis ajoutez `~/.local/bin` à votre PATH et redémarrez CadencR. » → "Install Sténo, then add `~/.local/bin` to your PATH and restart CadencR."
  - « Mettez Sténo à jour » → "Update Sténo"
  - « Cet onglet a besoin d'une version plus récente de Sténo. » → "This tab needs a newer version of Sténo."
  - « Réessayer » → "Retry"
- [ ] **Step 4: Run `npm test`.** It must pass.
- [ ] **Step 5: Commit** with the message `French and English strings, and the hand-off request`.

### Task 3: Listening bar

**Files:**
- Create: `src/projectChoice.ts`, `src/useListening.ts`, `src/ListeningBar.tsx`
- Test: `src/projectChoice.test.ts`, `src/ListeningBar.test.tsx`

**Interfaces:**
- Consumes: `Steno`, `StenoError` (Task 1); `t`, `Lang` (Task 2); from the SDK client, `visible`, `onVisibilityChange`, `context.feature.name`, `storage.get` and `storage.set`.
- Produces:
  - `PROJECT_KEY = "stenoProjectId"`;
  - `rememberedProject(projects: Project[], saved: number | null): number | null`, which returns `saved` only when it is in `projects`;
  - `useListening(steno, client): { state: ListenState | null; busy: boolean; error: StenoError | null; start(o): Promise<void>; stop(): Promise<void> }`;
  - `<ListeningBar steno client lang />`.

- [ ] **Step 1: Write failing tests.** Use `fakeSteno` and `@testing-library/react`, with fake timers for polling.
  - `forgotten_project_falls_back_to_none`:
    - storage holds `stenoProjectId = 7` and `list_projects` lists only id 1;
    - the menu shows « Aucun projet »;
    - Démarrer runs `listen start` without `--project`.
  - `remembered_project_is_proposed_and_saved`:
    - storage holds 1, so the menu shows « Atlas »;
    - choosing « Tarifs 2027 » (id 2) writes 2 to `stenoProjectId`.
  - `title_placeholder_is_feature_name`: with `context.feature.name` set to `"Export Atlas"`, the title field's placeholder is `"Export Atlas"` and its value is empty.
  - `start_runs_once_on_double_click`:
    - two clicks on Démarrer run exactly one `listen start`;
    - after it, `listen status` runs again;
    - the bar then shows « Écoute en cours » and the Arrêter button.
  - `app_closed_disables_start`: with `app_running` false, the bar shows « Ouvrez Sténo pour démarrer l'écoute » and Démarrer is disabled.
  - `polls_every_5s_only_when_visible`:
    - visible: 3 status calls after 10 s;
    - after `host.setVisible(false)`: no call during the next 10 s;
    - `setVisible(true)`: one call at once.
  - `nothing_starts_without_a_click`: after mounting, polling and a context change, no `listen start` and no `listen stop` was ever run.
  - `start_failure_shows_message`: `listen start` exits 1 with `Erreur : Sténo n'est pas ouvert…`, and that message appears in the bar.
- [ ] **Step 2: Run `npm test` and check the new tests fail.**
- [ ] **Step 3: Implement.**
  - Projects come from `steno.call<ProjectList>("list_projects")` once, when the bar mounts.
  - The title field is cleared after a successful start.
  - `busy` stays true from the click until the following `listenStatus()` has returned.
- [ ] **Step 4: Run `npm test`.** It must pass.
- [ ] **Step 5: Commit** with the message `Listening bar: start with a title and a project, stop, state every 5 s`.

### Task 4: Meetings list and search

**Files:**
- Create: `src/MeetingList.tsx`
- Test: `src/MeetingList.test.tsx`

**Interfaces:**
- Consumes: `Steno`, `MeetingPage`, `SearchResult`, `t`.
- Produces: `<MeetingList steno lang onOpen={(id: string) => void} />`.

- [ ] **Step 1: Write failing tests.**
  - `lists_recent_meetings`:
    - the first page comes from `list_meetings` with `{ limit: 50, offset: 0 }`;
    - each row shows the date as `dd/MM HH:mm` in local time, the title, and « compte rendu » when `has_report` is true, « — » otherwise.
  - `show_more_follows_next_offset`:
    - « Afficher plus » appears when `next_offset` is a number;
    - clicking it calls with `offset: 50` and appends the rows;
    - the button disappears when `next_offset` is null.
  - `search_debounced`:
    - typing « tarifs » calls `search_meetings` with `{ query: "tarifs" }` once, 300 ms after the last keystroke, and lists its `meetings` with their snippet;
    - clearing the field shows the recent list again without a new call.
  - `empty_state`: no meetings shows « Aucune réunion ».
  - `click_opens`: clicking a row calls `onOpen` with its id.
- [ ] **Step 2: Run `npm test` and check the new tests fail.**
- [ ] **Step 3: Implement.** Use the tab-kit `Input`, `Button` and `EmptyState`. A stale search answer, one arriving after a newer query, is ignored.
- [ ] **Step 4: Run `npm test`.** It must pass.
- [ ] **Step 5: Commit** with the message `Meetings list and search`.

### Task 5: Meeting view and hand-off box

**Files:**
- Create: `src/MeetingView.tsx`
- Test: `src/MeetingView.test.tsx`

**Interfaces:**
- Consumes: `Steno`, `MeetingDetail`, `Report`, `TranscriptPage`, `handoffRequest`, `t`.
- Produces: `<MeetingView steno lang id onBack={() => void} />`.

- [ ] **Step 1: Write failing tests.**
  - `shows_detail`: the view shows:
    - the title and the date;
    - participants as `display_name ?? label`, without duplicates;
    - decisions;
    - actions as `owner — text — due`.
  - `shows_report_markdown`: the markdown `# Titre\n- **Inès** — point` renders a heading and a list item with bold text.
  - `no_report_yet`: `markdown: null` shows « Pas encore de compte rendu ».
  - `report_html_is_not_rendered`: the markdown `<img src=x onerror=alert(1)>Bonjour` leaves no `img` element in the DOM.
  - `transcript_pages`:
    - the first page uses `{ id, offset: 0, limit: 200 }`;
    - « Afficher la suite » loads `offset: 200` and appends the segments;
    - the button disappears when `next_offset` is null.
  - `handoff_box_is_selectable_text`:
    - the box holds exactly `handoffRequest(lang, { id, title })`, in a read-only `<textarea>` that is selected on focus;
    - the copy hint and the `steno skill install` hint are shown.
  - `missing_meeting_shows_error`: when `get_meeting` exits 1 with `Erreur : réunion introuvable`, the view shows « réunion introuvable » and a Retour button.
- [ ] **Step 2: Run `npm test` and check the new tests fail.**
- [ ] **Step 3: Implement.**
  - Run `get_meeting`, `get_report` and the first `get_transcript` page in parallel; the queue from Task 1 keeps them within the limit.
  - Render the summary with `<ReactMarkdown skipHtml>`.
  - Keep the request text in a `<textarea readOnly>`, not on a clipboard, because the tab has no clipboard permission.
- [ ] **Step 4: Run `npm test`.** It must pass.
- [ ] **Step 5: Commit** with the message `Meeting view: summary, transcript pages and the hand-off request`.

### Task 6: App shell, notices, packaging and docs

**Files:**
- Create: `src/Notice.tsx`, `icon.svg`, `README.md`, `README.fr.md`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `registry/package.template.json`, `registry/submission.template.json`, `docs/manual-check.md`
- Modify: `src/App.tsx`, `src/main.tsx`
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes everything above.
- `<App client />` decides which screen to show:
  - the notice when the first `listenStatus()` fails with `missing` or `outdated`;
  - otherwise the listening bar, then either the meetings list or the meeting view.

- [ ] **Step 1: Write failing tests.**
  - `missing_steno_notice`: with `PLUGIN_EXEC_NOT_FOUND`, the app shows « Sténo est introuvable » and the PATH sentence, and the list is not shown.
  - `outdated_steno_notice`: with `unrecognized subcommand`, the app shows « Mettez Sténo à jour ».
  - `retry_after_notice`: Réessayer runs `listen status` again; when it succeeds, the bar and the list appear.
  - `open_and_back`: clicking a meeting shows its view, and Retour shows the list again with the search text kept.
  - `english_when_browser_is_english`: with `navigator.language` set to `en-US`, « Démarrer » is shown as "Start".
- [ ] **Step 2: Run `npm test` and check the new tests fail.**
- [ ] **Step 3: Implement** `App`, `Notice` and `main.tsx`.
  - `main.tsx` calls `connect()` and renders `<App client={client} />` with the language from `lang(navigator.language)`.
  - Draw `icon.svg` as a simple microphone mark that uses `currentColor`, under 32 KiB.
- [ ] **Step 4: Packaging and CI.**
  - `ci.yml` runs on push and pull requests on `ubuntu-latest`, with Node 22 or later:
    - `npm ci`;
    - `npm run typecheck`;
    - `npm test`;
    - `npm run build`;
    - then it downloads the CadencR CLI `0.15.7` from the `cli/v0.15.7` release of merkr-software/CadencR, checks its sha256 against that release's published checksum (copy the value into the workflow), and runs `cadencr plugin validate . --kind tab`.
  - `release.yml` runs on a tag `v*`:
    - the same build;
    - it stages `tab.json`, `icon.svg` and `dist/` in a folder named `steno`;
    - it runs `cadencr registry pack-tab --directory <stage> --output tab.tar.gz`;
    - it uploads `tab.tar.gz` and `icon.svg` to the GitHub release and prints the `sha256`.
  - The two `registry/*.template.json` files follow the registry's format:
    - `packages/steno-<version>.json` holds `{ "kind": "tab", "package": { "tab": {...}, "host": {...} } }`. `tab` has `id`, `name`, `description`, `version`, `repository: "https://github.com/GetSteno/steno-cadencr"`, `license: "MIT"`, `api_version: 1` and `distribution: { archive, sha256 }`. `host` is `{ "publisher": "getsteno", "compatibility": { "min_app_version": "0.16.0" } }`.
    - `submissions/steno-<version>.json` holds `{ schema_version: 2, package, source: { repository, commit, tag }, changelog }`.
- [ ] **Step 5: Docs.**
  - `README.md` and `README.fr.md` cover:
    - what the tab does;
    - its requirements: a Sténo version that has `steno listen` (PR #1078), `steno` on the login-shell PATH, and macOS or Linux x86-64;
    - the "I trust this code" consent and what the tab runs;
    - privacy: confidential meetings never shown, the tab only reads, listening only on a click;
    - local install by copying the built folder to `~/.cadencr/plugins/tabs/steno/`;
    - development commands.
  - `docs/manual-check.md` is the checklist for the manual run in CadencR on macOS, against Sténo built from PR #1078, with made-up meetings only:
    1. the list, the search and opening a meeting work;
    2. start with a title and a project, then check in Sténo's window that the meeting has that title and project;
    3. a second Start while listening does nothing;
    4. Stop works;
    5. with Sténo quit, the bar says to open Sténo;
    6. with `steno` removed from PATH, the notice appears;
    7. the hand-off text pasted into the conversation makes the agent read the meeting through MCP.
- [ ] **Step 6: Run `npm run typecheck && npm test && npm run build`, then `npm run validate` if `cadencr` is on PATH.** All of them must pass. Otherwise, say that validation is left to CI.
- [ ] **Step 7: Commit** with the message `App shell, notices, packaging and docs`.

## After the plan (needs the maintainer)

- Create the GitHub repository GetSteno/steno-cadencr (public, MIT) and push.
- Release Sténo with PR #1078.
- Run `docs/manual-check.md` in CadencR.
- Take screenshots on made-up data.
- Tag `v0.1.0`, then open the PR to `merkr-software/cadencr-registry`. A new publisher identity needs proof of authority over GetSteno.
