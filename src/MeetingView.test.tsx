import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MeetingView } from "./MeetingView";
import { handoffRequest } from "./handoff";
import { createSteno } from "./steno";
import { fakeSteno, type Route } from "../test/fakeSteno";

const ID = "2026-12-15-1030-point-atlas";
const TITLE = "Point d'équipe Atlas";
const STARTED = "2026-12-15T10:30:00+01:00";
const pad = (n: number) => String(n).padStart(2, "0");
const d = new Date(STARTED);
const local = `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

const json = (v: unknown) => ({ exitCode: 0, stdout: JSON.stringify(v) });
const argsOf = (a: string[]) => JSON.parse(a[a.indexOf("--args") + 1] ?? "{}") as Record<string, unknown>;

const detail = (over: Record<string, unknown> = {}) => ({
  meeting: { id: ID, title: TITLE, started_at: STARTED, ended_at: null, status: "done", project_id: 1 },
  speakers: [
    { label: "Eux", display_name: "Inès" },
    { label: "Moi", display_name: null },
    { label: "Eux2", display_name: "Inès" },
  ],
  decisions: [{ id: 1, text: "Garder la date de livraison." }],
  actions: [{ id: 1, owner: "Malo", text: "Envoyer le planning.", due: "vendredi", status: "open" }],
  ...over,
});
const report = (markdown: string | null) => ({ id: ID, markdown });
const seg = (n: number) => ({ speaker: "Eux", text: `phrase ${n}`, ts: "2026-12-15T10:31:00+01:00" });
const page = (from: number, count: number, next: number | null) => ({
  id: ID,
  segments: Array.from({ length: count }, (_, i) => seg(from + i)),
  next_offset: next,
  total: 400,
});

const open: { close(): void }[] = [];
async function setup(routes: Record<string, Route>, onBack: () => void = () => {}) {
  const f = await fakeSteno({
    "mcp call get_meeting": () => json(detail()),
    "mcp call get_report": () => json(report("# Titre")),
    "mcp call get_transcript": () => json(page(0, 2, null)),
    ...routes,
  });
  open.push(f.client, f.host);
  render(<MeetingView steno={createSteno(f.client)} lang="fr" id={ID} onBack={onBack} />);
  return f;
}

afterEach(() => {
  cleanup();
  while (open.length) open.pop()?.close();
});

describe("MeetingView", () => {
  it("shows_detail", async () => {
    await setup({});
    await screen.findByRole("heading", { name: TITLE });
    expect(screen.getByText(local)).toBeTruthy();
    expect(within(screen.getByRole("heading", { name: "Participants" }).parentElement as HTMLElement).getAllByText("Inès")).toHaveLength(1);
    expect(screen.getByText("Moi")).toBeTruthy();
    expect(screen.getByText("Garder la date de livraison.")).toBeTruthy();
    expect(screen.getByText("Malo — Envoyer le planning. — vendredi")).toBeTruthy();
  });

  it("shows_report_markdown", async () => {
    await setup({ "mcp call get_report": () => json(report("# Titre\n- **Inès** — point")) });
    await screen.findByRole("heading", { name: "Titre" });
    const strong = document.querySelector("li > strong");
    expect(strong?.textContent).toBe("Inès");
    expect(strong?.parentElement?.textContent).toBe("Inès — point");
  });

  it("no_report_yet", async () => {
    await setup({ "mcp call get_report": () => json({ id: ID, markdown: null, message: "pas encore de compte rendu" }) });
    await screen.findByText("Pas encore de compte rendu");
  });

  it("report_html_is_not_rendered", async () => {
    const { calls } = await setup({
      "mcp call get_report": () => json(report("<img src=x onerror=alert(1)>Bonjour")),
    });
    await screen.findByText(/Bonjour/);
    expect(calls.some((c) => c[2] === "get_report")).toBe(true);
    expect(document.querySelector("img")).toBeNull();
  });

  it("transcript_pages", async () => {
    const { calls } = await setup({
      "mcp call get_transcript": (args) =>
        argsOf(args).offset === 200 ? json(page(200, 1, null)) : json(page(0, 2, 200)),
    });
    await screen.findByText("phrase 0");
    const transcripts = () => calls.filter((c) => c[2] === "get_transcript");
    expect(argsOf(transcripts()[0] ?? [])).toEqual({ id: ID, offset: 0, limit: 200 });
    fireEvent.click(screen.getByRole("button", { name: "Afficher la suite" }));
    await screen.findByText("phrase 200");
    expect(screen.getByText("phrase 0")).toBeTruthy();
    expect(argsOf(transcripts()[1] ?? [])).toEqual({ id: ID, offset: 200, limit: 200 });
    expect(screen.queryByRole("button", { name: "Afficher la suite" })).toBeNull();
  });

  it("handoff_box_is_selectable_text", async () => {
    await setup({});
    const box = (await screen.findByRole("textbox")) as HTMLTextAreaElement;
    expect(box.readOnly).toBe(true);
    expect(box.value).toBe(handoffRequest("fr", { id: ID, title: TITLE }));
    const select = vi.spyOn(box, "select");
    fireEvent.focus(box);
    expect(select).toHaveBeenCalled();
    expect(screen.getByText("Copiez cette demande (⌘C ou Ctrl+C) et collez-la dans la conversation.")).toBeTruthy();
    expect(screen.getByText(/steno skill install/)).toBeTruthy();
  });

  it("missing_meeting_shows_error", async () => {
    const onBack = vi.fn();
    await setup({ "mcp call get_meeting": () => ({ exitCode: 1, stderr: "Erreur : réunion introuvable" }) }, onBack);
    await screen.findByText("réunion introuvable");
    fireEvent.click(screen.getByRole("button", { name: "Retour" }));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
  });

  it("report_failure_keeps_the_rest", async () => {
    await setup({ "mcp call get_report": () => ({ exitCode: 1, stderr: "Erreur : rapport illisible" }) });
    await screen.findByText("rapport illisible");
    expect(screen.getByText("phrase 0")).toBeTruthy();
  });

  it("report_images_and_links_are_inert", async () => {
    await setup({
      "mcp call get_report": () => json(report("![x](https://example.com/p.png) voir [la note](https://example.com)")),
    });
    await screen.findByText(/la note/);
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("a")).toBeNull();
  });

  it("stale_transcript_page_is_ignored", async () => {
    let releaseA: () => void = () => {};
    const gateA = new Promise<void>((r) => (releaseA = r));
    const mk = (who: string, n: number, next: number | null) => ({
      id: who,
      segments: [{ speaker: "Eux", text: `${who} ${n}`, ts: STARTED }],
      next_offset: next,
      total: 2,
    });
    const f = await fakeSteno({
      "mcp call get_meeting": (args) =>
        json(detail({ meeting: { id: argsOf(args).id, title: `T ${String(argsOf(args).id)}`, started_at: STARTED, ended_at: null, status: "done", project_id: null } })),
      "mcp call get_report": () => json(report("# R")),
      "mcp call get_transcript": async (args) => {
        const { id, offset } = argsOf(args) as { id: string; offset: number };
        if (id === "A" && offset === 200) {
          await gateA;
          return json(mk("A", 200, null));
        }
        return json(mk(id, offset, offset === 0 ? 200 : null));
      },
    });
    open.push(f.client, f.host);
    const steno = createSteno(f.client);
    const view = (id: string) => <MeetingView steno={steno} lang="fr" id={id} onBack={() => {}} />;
    const { rerender } = render(view("A"));
    await screen.findByText("A 0");
    fireEvent.click(screen.getByRole("button", { name: "Afficher la suite" }));
    rerender(view("B"));
    await screen.findByText("B 0");
    releaseA();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("A 200")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Afficher la suite" }));
    await screen.findByText("B 200");
    expect(screen.getByText("B 0")).toBeTruthy();
    expect(screen.queryByText("A 200")).toBeNull();
  });

  it("transcript_shows_display_names", async () => {
    await setup({});
    await screen.findByText("phrase 0");
    const first = screen.getByText("phrase 0").closest("li") as HTMLElement;
    expect(within(first).getByText("Inès")).toBeTruthy();
    expect(within(first).queryByText("Eux")).toBeNull();
  });

  it("transcript_keeps_label_without_display_name", async () => {
    await setup({
      "mcp call get_transcript": () =>
        json({ id: ID, segments: [{ speaker: "Moi", text: "salut", ts: STARTED }], next_offset: null, total: 1 }),
    });
    const line = (await screen.findByText("salut")).closest("li") as HTMLElement;
    expect(within(line).getByText("Moi")).toBeTruthy();
  });

  it("hand_off_box_is_labelled_and_loading_is_shown", async () => {
    await setup({});
    expect(screen.getByText("Chargement…")).toBeTruthy();
    expect(await screen.findByLabelText("Aller plus loin avec l'agent", { selector: "textarea" })).toBeTruthy();
    expect(screen.queryByText("Chargement…")).toBeNull();
  });

  it("detail_error_is_announced", async () => {
    await setup({ "mcp call get_meeting": () => ({ exitCode: 1, stderr: "Erreur : réunion introuvable" }) });
    expect((await screen.findByRole("status")).textContent).toBe("réunion introuvable");
  });
});
