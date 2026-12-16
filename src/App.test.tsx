import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CadencrError } from "@cadencr/tab-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { fakeSteno, type Route } from "../test/fakeSteno";

const json = (v: unknown) => ({ exitCode: 0, stdout: JSON.stringify(v) });
const meeting = (id: string, title: string) => ({
  id,
  title,
  started_at: "2026-12-15T10:30:00+01:00",
  ended_at: null,
  status: "done",
  project_id: null,
  tags: [],
  has_report: true,
});
const ID = "2026-12-15-1030-point-atlas";
const TITLE = "Point d'équipe Atlas";

const okRoutes: Record<string, Route> = {
  "listen status": () => json({ listening: false, app_running: true }),
  "mcp call list_projects": () => json({ projects: [] }),
  "mcp call list_meetings": () => json({ meetings: [meeting(ID, TITLE), meeting("b", "Rétro sprint 42")], next_offset: null }),
  "mcp call search_meetings": () =>
    json({ meetings: [{ id: ID, title: TITLE, started_at: "2026-12-15T10:30:00+01:00", snippet: "…atlas…", tags: [] }], hits: [] }),
  "mcp call get_meeting": () =>
    json({
      meeting: { id: ID, title: TITLE, started_at: "2026-12-15T10:30:00+01:00", ended_at: null, status: "done", project_id: null },
      speakers: [],
      decisions: [],
      actions: [],
    }),
  "mcp call get_report": () => json({ id: ID, version: 1, correlated: false, markdown: "# Titre" }),
  "mcp call get_transcript": () => json({ id: ID, segments: [], next_offset: null, total: 0 }),
};

const open: { close(): void }[] = [];
async function setup(routes: Record<string, Route>, language?: "fr" | "en") {
  const f = await fakeSteno({ ...okRoutes, ...routes });
  open.push(f.client, f.host);
  render(<App client={f.client} lang={language ?? "fr"} />);
  return f;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  while (open.length) open.pop()?.close();
});

describe("App", () => {
  it("missing_steno_notice", async () => {
    await setup({ "listen status": () => new CadencrError("PLUGIN_EXEC_NOT_FOUND", "steno not found") });
    await screen.findByText("Sténo est introuvable");
    expect(screen.getByText(/~\/\.local\/bin/)).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.queryByRole("button", { name: "Démarrer" })).toBeNull();
  });

  it("outdated_steno_notice", async () => {
    await setup({ "listen status": () => ({ exitCode: 2, stderr: "error: unrecognized subcommand 'listen'" }) });
    await screen.findByText("Mettez Sténo à jour");
    expect(screen.getByText("Cet onglet a besoin d'une version plus récente de Sténo.")).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it("retry_after_notice", async () => {
    let fail = true;
    const { calls } = await setup({
      "listen status": () =>
        fail ? new CadencrError("PLUGIN_EXEC_NOT_FOUND", "steno not found") : json({ listening: false, app_running: true }),
    });
    await screen.findByText("Sténo est introuvable");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await screen.findByRole("button", { name: "Démarrer" });
    await screen.findByText(TITLE);
    expect(screen.queryByText("Sténo est introuvable")).toBeNull();
    expect(calls.filter((c) => c[0] === "listen" && c[1] === "status").length).toBeGreaterThanOrEqual(2);
  });

  it("open_and_back", async () => {
    await setup({});
    const search = (await screen.findByPlaceholderText("Rechercher…")) as HTMLInputElement;
    await screen.findByText(TITLE);
    fireEvent.change(search, { target: { value: "atlas" } });
    await waitFor(() => expect(screen.getByText("…atlas…")).toBeTruthy());
    fireEvent.click(screen.getByText(TITLE));
    await screen.findByRole("heading", { name: TITLE });
    expect(screen.queryByPlaceholderText("Rechercher…")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retour" }));
    const again = (await screen.findByPlaceholderText("Rechercher…")) as HTMLInputElement;
    expect(again.value).toBe("atlas");
  });

  it("english_when_browser_is_english", async () => {
    vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
    const f = await fakeSteno(okRoutes);
    open.push(f.client, f.host);
    render(<App client={f.client} />);
    await screen.findByRole("button", { name: "Start" });
    expect(screen.queryByRole("button", { name: "Démarrer" })).toBeNull();
    await waitFor(() => expect(screen.getByPlaceholderText("Search…")).toBeTruthy());
  });

  it("install_link_opens_the_url_through_the_host", async () => {
    const f = await setup({ "listen status": () => new CadencrError("PLUGIN_EXEC_NOT_FOUND", "steno not found") });
    f.host.handle("ui.openExternal", () => null);
    fireEvent.click(await screen.findByRole("button", { name: "Instructions d'installation" }));
    await waitFor(() =>
      expect(f.host.requests.find((r) => r.method === "ui.openExternal")?.params).toEqual({
        url: "https://github.com/GetSteno/Steno#installation",
      }),
    );
  });

  it("backticked_text_is_shown_as_code", async () => {
    await setup({ "listen status": () => new CadencrError("PLUGIN_EXEC_NOT_FOUND", "steno not found") });
    const code = await screen.findByText("~/.local/bin");
    expect(code.tagName).toBe("CODE");
    expect(document.body.textContent).not.toContain("`");
  });

  it("shows_loading_then_sets_document_language", async () => {
    await setup({}, "en");
    expect(screen.getByText("Loading…")).toBeTruthy();
    await screen.findByRole("button", { name: "Start" });
    expect(document.documentElement.lang).toBe("en");
  });

  it("unexpected_answer_shape_shows_a_message_and_recovers", async () => {
    let broken = true;
    await setup({
      "mcp call list_meetings": () => (broken ? json({ next_offset: null }) : json({ meetings: [meeting(ID, TITLE)], next_offset: null })),
    });
    await screen.findByText("Une erreur inattendue est survenue.");
    expect(screen.getByRole("status").textContent).toContain("Une erreur inattendue est survenue.");
    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await screen.findByText(TITLE);
    expect(screen.queryByText("Une erreur inattendue est survenue.")).toBeNull();
  });
});
