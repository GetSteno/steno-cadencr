import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CadencrError } from "@cadencr/tab-sdk";
import { afterEach, describe, expect, it } from "vitest";
import { createSteno, StenoError, type StenoFailure } from "./steno";
import { fakeSteno } from "../test/fakeSteno";

const fixture = (name: string) => readFileSync(resolve(process.cwd(), "test/fixtures", `${name}.json`), "utf8");

const open: { close(): void }[] = [];
afterEach(() => {
  while (open.length) open.pop()?.close();
});
async function setup(routes: Parameters<typeof fakeSteno>[0]) {
  const f = await fakeSteno(routes);
  open.push(f.client, f.host);
  return { ...f, steno: createSteno(f.client) };
}
async function failureOf(p: Promise<unknown>): Promise<StenoFailure> {
  try {
    await p;
  } catch (e) {
    if (e instanceof StenoError) return e.failure;
    throw e;
  }
  throw new Error("expected a StenoError");
}

describe("steno command layer", () => {
  it("start_passes_title_and_project", async () => {
    const { steno, host, calls } = await setup({ "listen start": () => ({ exitCode: 0 }) });
    let timeout: number | undefined;
    host.handle("exec.run", ({ args, timeoutMs }) => {
      calls.push(args ?? []);
      timeout = timeoutMs;
      return { exitCode: 0, success: true, stdout: "", stderr: "", durationMs: 1 };
    });
    await steno.listenStart({ title: "Point d'équipe Atlas", projectId: 1 });
    expect(calls).toEqual([["listen", "start", "--title", "Point d'équipe Atlas", "--project", "1"]]);
    expect(timeout).toBe(30000);
  });

  it("start_omits_blank_title_and_absent_project", async () => {
    const { steno, calls } = await setup({ "listen start": () => ({ exitCode: 0 }) });
    await steno.listenStart({ title: "   " });
    expect(calls).toEqual([["listen", "start"]]);
  });

  it("title_starting_with_dash_is_passed_as_is", async () => {
    const { steno, calls } = await setup({ "listen start": () => ({ exitCode: 0 }) });
    await steno.listenStart({ title: "-1 jour" });
    expect(calls).toEqual([["listen", "start", "--title", "-1 jour"]]);
  });

  it("stop_runs_listen_stop", async () => {
    const { steno, calls } = await setup({ "listen stop": () => ({ exitCode: 0 }) });
    await steno.listenStop();
    expect(calls).toEqual([["listen", "stop"]]);
  });

  it("call_passes_args_as_json", async () => {
    const { steno, host, calls } = await setup({});
    const timeouts: (number | undefined)[] = [];
    host.handle("exec.run", ({ args, timeoutMs }) => {
      calls.push(args ?? []);
      timeouts.push(timeoutMs);
      return { exitCode: 0, success: true, stdout: fixture("list-meetings"), stderr: "", durationMs: 1 };
    });
    await steno.call("list_meetings", { limit: 50, offset: 0 });
    await steno.call("list_projects");
    expect(calls).toEqual([
      ["mcp", "call", "list_meetings", "--args", '{"limit":50,"offset":0}'],
      ["mcp", "call", "list_projects"],
    ]);
    expect(timeouts).toEqual([20000, 20000]);
  });

  it("status_parses_json", async () => {
    const { steno } = await setup({ "listen status": () => ({ exitCode: 0, stdout: fixture("listen-status") }) });
    expect(await steno.listenStatus()).toEqual({ listening: false, app_running: true });
  });

  it("failed_strips_error_prefix", async () => {
    for (const stderr of ["Erreur : réunion introuvable\n", "Error: réunion introuvable\n"]) {
      const { steno } = await setup({ "mcp call get_meeting": () => ({ exitCode: 1, stderr }) });
      expect(await failureOf(steno.call("get_meeting", { id: "x" }))).toEqual({
        kind: "failed",
        message: "réunion introuvable",
      });
    }
  });

  it("outdated_steno_is_recognized", async () => {
    const a = await setup({ "listen status": () => ({ exitCode: 2, stderr: "error: unrecognized subcommand 'listen'" }) });
    expect(await failureOf(a.steno.listenStatus())).toEqual({ kind: "outdated" });
    const b = await setup({ "mcp call list_projects": () => ({ exitCode: 2, stderr: "error: unexpected argument 'call' found" }) });
    expect(await failureOf(b.steno.call("list_projects"))).toEqual({ kind: "outdated" });
  });

  it("outdated_needs_exit_code_2", async () => {
    const { steno } = await setup({
      "mcp call get_meeting": () => ({ exitCode: 1, stderr: "Erreur : unexpected argument dans le texte" }),
    });
    expect((await failureOf(steno.call("get_meeting", { id: "x" }))).kind).toBe("failed");
  });

  it("empty_stderr_gets_a_fallback_message", async () => {
    const a = await setup({ "listen status": () => ({ exitCode: 3 }) });
    expect(await failureOf(a.steno.listenStatus())).toEqual({ kind: "failed", message: "steno ended with status 3" });
    const b = await setup({});
    b.host.handle("exec.run", () => ({ exitCode: null, success: false, stdout: "", stderr: "", durationMs: 1 }));
    expect(await failureOf(b.steno.listenStatus())).toEqual({ kind: "failed", message: "steno ended with status signal" });
  });

  it("missing_steno_is_recognized", async () => {
    const { steno } = await setup({
      "listen status": () => new CadencrError("PLUGIN_EXEC_NOT_FOUND", "steno not found"),
    });
    expect(await failureOf(steno.listenStatus())).toEqual({ kind: "missing" });
  });

  it("other_host_errors_keep_their_code", async () => {
    const { steno } = await setup({ "listen status": () => new CadencrError("PLUGIN_EXEC_TIMEOUT", "too slow") });
    expect(await failureOf(steno.listenStatus())).toEqual({
      kind: "host",
      code: "PLUGIN_EXEC_TIMEOUT",
      message: "too slow",
    });
  });

  it("non_json_stdout_is_failed", async () => {
    const { steno } = await setup({ "listen status": () => ({ exitCode: 0, stdout: "oops" }) });
    expect((await failureOf(steno.listenStatus())).kind).toBe("failed");
  });

  it("at_most_three_commands_run_at_once", async () => {
    const { steno, host } = await setup({});
    let pending = 0;
    let peak = 0;
    const releases: (() => void)[] = [];
    host.handle("exec.run", () => {
      pending++;
      peak = Math.max(peak, pending);
      return new Promise((resolve) => {
        releases.push(() => {
          pending--;
          resolve({ exitCode: 0, success: true, stdout: "{}", stderr: "", durationMs: 1 });
        });
      });
    });
    const all = Array.from({ length: 5 }, () => steno.call("list_projects"));
    await new Promise((r) => setTimeout(r, 50));
    expect(releases.length).toBe(3);
    while (releases.length) {
      releases.shift()?.();
      await new Promise((r) => setTimeout(r, 20));
    }
    await expect(Promise.all(all)).resolves.toHaveLength(5);
    expect(peak).toBeLessThanOrEqual(3);
  });
});
