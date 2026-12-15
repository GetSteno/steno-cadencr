import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MeetingList } from "./MeetingList";
import { createSteno } from "./steno";
import { fakeSteno, type Route } from "../test/fakeSteno";

const pad = (n: number) => String(n).padStart(2, "0");
const local = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const meeting = (id: string, title: string, started_at: string, has_report: boolean) => ({
  id,
  title,
  started_at,
  ended_at: null,
  status: "done",
  project_id: null,
  tags: [],
  has_report,
});
const A = meeting("a", "Point d'équipe Atlas", "2026-12-15T10:30:00+01:00", true);
const B = meeting("b", "Rétro sprint 42", "2026-12-14T09:05:00+01:00", false);
const C = meeting("c", "Atelier tarifs", "2026-12-13T15:00:00+01:00", true);

const json = (v: unknown) => ({ exitCode: 0, stdout: JSON.stringify(v) });
const argsOf = (a: string[]) => JSON.parse(a[a.indexOf("--args") + 1] ?? "{}") as Record<string, unknown>;
const listCalls = (calls: string[][], tool: string) => calls.filter((c) => c[2] === tool);

const open: { close(): void }[] = [];
async function setup(routes: Record<string, Route>, onOpen: (id: string) => void = () => {}) {
  const f = await fakeSteno(routes);
  open.push(f.client, f.host);
  render(<MeetingList steno={createSteno(f.client)} lang="fr" onOpen={onOpen} />);
  return f;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  while (open.length) open.pop()?.close();
});

describe("MeetingList", () => {
  it("lists_recent_meetings", async () => {
    const { calls } = await setup({ "mcp call list_meetings": () => json({ meetings: [A, B], next_offset: null }) });
    await screen.findByText("Point d'équipe Atlas");
    expect(argsOf(listCalls(calls, "list_meetings")[0] ?? [])).toEqual({ limit: 50, offset: 0 });
    expect(screen.getByText(local(A.started_at))).toBeTruthy();
    expect(screen.getByText(local(B.started_at))).toBeTruthy();
    expect(screen.getAllByText("compte rendu")).toHaveLength(1);
    expect(screen.getAllByText("—")).toHaveLength(1);
  });

  it("show_more_follows_next_offset", async () => {
    const { calls } = await setup({
      "mcp call list_meetings": (args) =>
        argsOf(args).offset === 50 ? json({ meetings: [C], next_offset: null }) : json({ meetings: [A], next_offset: 50 }),
    });
    fireEvent.click(await screen.findByRole("button", { name: "Afficher plus" }));
    await screen.findByText("Atelier tarifs");
    expect(screen.getByText("Point d'équipe Atlas")).toBeTruthy();
    expect(argsOf(listCalls(calls, "list_meetings")[1] ?? [])).toEqual({ limit: 50, offset: 50 });
    expect(screen.queryByRole("button", { name: "Afficher plus" })).toBeNull();
  });

  it("search_debounced", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = await setup({
      "mcp call list_meetings": () => json({ meetings: [A], next_offset: null }),
      "mcp call search_meetings": () =>
        json({
          meetings: [{ id: "c", title: "Atelier tarifs", started_at: C.started_at, snippet: "…les tarifs 2027…", tags: [] }],
          hits: [],
        }),
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    const input = screen.getByPlaceholderText("Rechercher…");
    for (const q of ["t", "ta", "tarifs"]) {
      fireEvent.change(input, { target: { value: q } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
    }
    expect(listCalls(calls, "search_meetings")).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    const searches = listCalls(calls, "search_meetings");
    expect(searches).toHaveLength(1);
    expect(argsOf(searches[0] ?? [])).toEqual({ query: "tarifs" });
    await screen.findByText("…les tarifs 2027…");
    expect(screen.queryByText("Point d'équipe Atlas")).toBeNull();

    const listBefore = listCalls(calls, "list_meetings").length;
    fireEvent.change(input, { target: { value: "" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(screen.getByText("Point d'équipe Atlas")).toBeTruthy();
    expect(listCalls(calls, "search_meetings")).toHaveLength(1);
    expect(listCalls(calls, "list_meetings")).toHaveLength(listBefore);
  });

  it("stale_search_answer_is_ignored", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const hit = (id: string, title: string) => ({ id, title, started_at: C.started_at, snippet: `snip ${id}`, tags: [] });
    await setup({
      "mcp call list_meetings": () => json({ meetings: [A], next_offset: null }),
      "mcp call search_meetings": async (args) => {
        if (argsOf(args).query === "slow") {
          await new Promise((r) => setTimeout(r, 1000));
          return json({ meetings: [hit("s", "Lent")], hits: [] });
        }
        return json({ meetings: [hit("f", "Rapide")], hits: [] });
      },
    });
    const input = screen.getByPlaceholderText("Rechercher…");
    fireEvent.change(input, { target: { value: "slow" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    fireEvent.change(input, { target: { value: "fast" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByText("Rapide")).toBeTruthy();
    expect(screen.queryByText("Lent")).toBeNull();
  });

  it("empty_state", async () => {
    await setup({ "mcp call list_meetings": () => json({ meetings: [], next_offset: null }) });
    await screen.findByText("Aucune réunion");
  });

  it("click_opens", async () => {
    const onOpen = vi.fn();
    await setup({ "mcp call list_meetings": () => json({ meetings: [A, B], next_offset: null }) }, onOpen);
    fireEvent.click(await screen.findByText("Rétro sprint 42"));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith("b"));
  });

  it("failure_shows_message", async () => {
    await setup({ "mcp call list_meetings": () => ({ exitCode: 1, stderr: "Erreur : base verrouillée" }) });
    await screen.findByText("base verrouillée");
  });

  it("show_more_drops_ids_already_listed", async () => {
    await setup({
      "mcp call list_meetings": (args) =>
        argsOf(args).offset === 50 ? json({ meetings: [A, C], next_offset: null }) : json({ meetings: [A, B], next_offset: 50 }),
    });
    fireEvent.click(await screen.findByRole("button", { name: "Afficher plus" }));
    await screen.findByText("Atelier tarifs");
    expect(screen.getAllByText("Point d'équipe Atlas")).toHaveLength(1);
  });

  it("query_without_letter_or_digit_is_not_searched", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = await setup({ "mcp call list_meetings": () => json({ meetings: [A], next_offset: null }) });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    fireEvent.change(screen.getByLabelText("Rechercher…"), { target: { value: " ?! " } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(listCalls(calls, "search_meetings")).toHaveLength(0);
    expect(screen.getByText("Point d'équipe Atlas")).toBeTruthy();
  });

  it("search_input_and_errors_are_accessible", async () => {
    await setup({ "mcp call list_meetings": () => ({ exitCode: 1, stderr: "Erreur : base verrouillée" }) });
    expect((await screen.findByRole("status")).textContent).toBe("base verrouillée");
    expect(screen.getByLabelText("Rechercher…")).toBeTruthy();
  });
});
