import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createTabContext } from "@cadencr/tab-sdk/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ListeningBar } from "./ListeningBar";
import { createSteno } from "./steno";
import { fakeSteno, type Route } from "../test/fakeSteno";

const projects = JSON.stringify({
  projects: [
    { id: 1, name: "Atlas", archived: false, context: "", meeting_count: 3, open_actions: 1, last_meeting_at: null, next_meeting_at: null },
    { id: 2, name: "Tarifs 2027", archived: false, context: "", meeting_count: 1, open_actions: 0, last_meeting_at: null, next_meeting_at: null },
  ],
});

const status = (listening: boolean, app_running = true): Route => () => ({
  exitCode: 0,
  stdout: JSON.stringify({ listening, app_running }),
});

const open: { close(): void }[] = [];
async function setup(routes: Record<string, Route>, opts?: Parameters<typeof fakeSteno>[1]) {
  const f = await fakeSteno(
    { "mcp call list_projects": () => ({ exitCode: 0, stdout: projects }), "listen status": status(false), ...routes },
    opts,
  );
  open.push(f.client, f.host);
  const steno = createSteno(f.client);
  const view = render(<ListeningBar steno={steno} client={f.client} lang="fr" />);
  return { ...f, view };
}
const count = (calls: string[][], a: string, b: string) => calls.filter((c) => c[0] === a && c[1] === b).length;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  while (open.length) open.pop()?.close();
});

describe("ListeningBar", () => {
  it("forgotten_project_falls_back_to_none", async () => {
    const { calls, host } = await setup({ "listen start": () => ({ exitCode: 0 }) }, { storage: { stenoProjectId: 7 } });
    await screen.findByRole("option", { name: "Tarifs 2027" });
    const select = screen.getByLabelText("Projet Sténo") as HTMLSelectElement;
    expect(select.selectedOptions[0]?.textContent).toBe("Aucun projet");
    fireEvent.click(screen.getByRole("button", { name: "Démarrer" }));
    await waitFor(() => expect(count(calls, "listen", "start")).toBe(1));
    expect(calls.find((c) => c[1] === "start")).toEqual(["listen", "start"]);
    void host;
  });

  it("remembered_project_is_proposed_and_saved", async () => {
    const { host } = await setup({}, { storage: { stenoProjectId: 1 } });
    await screen.findByRole("option", { name: "Tarifs 2027" });
    const select = screen.getByLabelText("Projet Sténo") as HTMLSelectElement;
    await waitFor(() => expect(select.selectedOptions[0]?.textContent).toBe("Atlas"));
    fireEvent.change(select, { target: { value: "2" } });
    await waitFor(() => expect(host.storage.get("stenoProjectId")).toBe(2));
  });

  it("title_placeholder_is_feature_name", async () => {
    const base = createTabContext();
    const ctx = createTabContext({ feature: { ...base.feature, name: "Export Atlas" } });
    await setup({}, { context: ctx });
    const input = (await screen.findByLabelText("Titre de la réunion")) as HTMLInputElement;
    expect(input.placeholder).toBe("Export Atlas");
    expect(input.value).toBe("");
  });

  it("start_runs_once_on_double_click", async () => {
    let listening = false;
    const { calls } = await setup({
      "listen status": () => ({ exitCode: 0, stdout: JSON.stringify({ listening, app_running: true }) }),
      "listen start": async () => {
        await new Promise((r) => setTimeout(r, 30));
        listening = true;
        return { exitCode: 0 };
      },
    });
    const button = await screen.findByRole("button", { name: "Démarrer" });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    const statusBefore = count(calls, "listen", "status");
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByText("Écoute en cours");
    await screen.findByRole("button", { name: "Arrêter" });
    expect(count(calls, "listen", "start")).toBe(1);
    expect(count(calls, "listen", "status")).toBeGreaterThan(statusBefore);
  });

  it("app_closed_disables_start", async () => {
    await setup({ "listen status": status(false, false) });
    await screen.findByText("Ouvrez Sténo pour démarrer l'écoute");
    expect((screen.getByRole("button", { name: "Démarrer" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("polls_every_5s_only_when_visible", async () => {
    const f = await fakeSteno({
      "mcp call list_projects": () => ({ exitCode: 0, stdout: projects }),
      "listen status": status(false),
    });
    open.push(f.client, f.host);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ListeningBar steno={createSteno(f.client)} client={f.client} lang="fr" />);
    // Small steps let each answer arrive before the next tick (a tick is skipped while a read is in flight).
    for (let i = 0; i < 100; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
    }
    expect(count(f.calls, "listen", "status")).toBe(3);
    act(() => f.host.setVisible(false));
    const hidden = count(f.calls, "listen", "status");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(count(f.calls, "listen", "status")).toBe(hidden);
    act(() => f.host.setVisible(true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(count(f.calls, "listen", "status")).toBe(hidden + 1);
  });

  it("nothing_starts_without_a_click", async () => {
    const f = await fakeSteno({
      "mcp call list_projects": () => ({ exitCode: 0, stdout: projects }),
      "listen status": status(false),
    });
    open.push(f.client, f.host);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ListeningBar steno={createSteno(f.client)} client={f.client} lang="fr" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_000);
    });
    const base = createTabContext();
    act(() => f.host.setContext(createTabContext({ feature: { ...base.feature, name: "Autre" } })));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(count(f.calls, "listen", "start")).toBe(0);
    expect(count(f.calls, "listen", "stop")).toBe(0);
  });

  it("start_failure_shows_message", async () => {
    await setup({ "listen start": () => ({ exitCode: 1, stderr: "Erreur : Sténo n'est pas ouvert…" }) });
    const button = await screen.findByRole("button", { name: "Démarrer" });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    await screen.findByText("Sténo n'est pas ouvert…");
  });

  it("start_error_survives_polls_until_next_click", async () => {
    let fail = true;
    const f = await fakeSteno({
      "mcp call list_projects": () => ({ exitCode: 0, stdout: projects }),
      "listen status": status(false),
      "listen start": () => (fail ? { exitCode: 1, stderr: "Erreur : Sténo n'est pas ouvert…" } : { exitCode: 0 }),
    });
    open.push(f.client, f.host);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ListeningBar steno={createSteno(f.client)} client={f.client} lang="fr" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    fireEvent.click(screen.getByRole("button", { name: "Démarrer" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.getByText("Sténo n'est pas ouvert…")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(screen.getByText("Sténo n'est pas ouvert…")).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Démarrer" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.queryByText("Sténo n'est pas ouvert…")).toBeNull();
  });

  it("slow_status_is_not_polled_again_while_in_flight", async () => {
    const f = await fakeSteno({
      "mcp call list_projects": () => ({ exitCode: 0, stdout: projects }),
      "listen status": () => new Promise(() => {}),
    });
    open.push(f.client, f.host);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ListeningBar steno={createSteno(f.client)} client={f.client} lang="fr" />);
    // The SDK gives up on an unanswered request after about 10 s; before that, ticks must wait.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9_000);
    });
    expect(count(f.calls, "listen", "status")).toBe(1);
  });

  it("stop_runs_listen_stop_once", async () => {
    let listening = true;
    const { calls } = await setup({
      "listen status": () => ({ exitCode: 0, stdout: JSON.stringify({ listening, app_running: true }) }),
      "listen stop": () => {
        listening = false;
        return { exitCode: 0 };
      },
    });
    const stop = await screen.findByRole("button", { name: "Arrêter" });
    fireEvent.click(stop);
    fireEvent.click(stop);
    await screen.findByRole("button", { name: "Démarrer" });
    expect(count(calls, "listen", "stop")).toBe(1);
  });

  it("already_listening_shows_stop_and_never_start", async () => {
    const { calls } = await setup({ "listen status": status(true) });
    await screen.findByRole("button", { name: "Arrêter" });
    expect(screen.queryByRole("button", { name: "Démarrer" })).toBeNull();
    expect(screen.queryByLabelText("Titre de la réunion")).toBeNull();
    expect(count(calls, "listen", "start")).toBe(0);
    expect(calls.some((c) => c[0] === "mcp" && c[2] !== "list_projects")).toBe(false);
  });

  it("errors_are_announced_in_the_user_language", async () => {
    await setup({ "listen start": () => ({ exitCode: 2, stderr: "error: unrecognized subcommand 'listen'" }) });
    const button = await screen.findByRole("button", { name: "Démarrer" });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    const msg = await screen.findByRole("status");
    expect(msg.textContent).toBe("Mettez Sténo à jour");
  });
});
