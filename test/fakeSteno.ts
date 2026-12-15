import { connect, CadencrError } from "@cadencr/tab-sdk";
import { createTestHost, type TestHostOptions } from "@cadencr/tab-sdk/testing";

export type Reply = { exitCode: number; stdout?: string; stderr?: string };
export type Route = (args: string[]) => Reply | Error | Promise<Reply | Error>;

/** Route key: the first two arguments joined by a space, or `mcp call <tool>`. */
export function routeKey(args: string[]): string {
  return args[0] === "mcp" && args[1] === "call" ? `mcp call ${args[2] ?? ""}` : args.slice(0, 2).join(" ");
}

/**
 * A fake CadencR host whose `exec.run` answers from `routes`. A route returning
 * (or throwing) an Error makes the exec reject; a CadencrError keeps its code.
 * An unrouted call answers exit 127 and names the route on stderr.
 */
export async function fakeSteno(routes: Record<string, Route>, opts?: TestHostOptions) {
  const host = createTestHost(opts);
  const client = await connect({ transport: host.transport });
  const calls: string[][] = [];
  host.handle("exec.run", async ({ args }) => {
    const argv = args ?? [];
    calls.push(argv);
    const key = routeKey(argv);
    const route = routes[key];
    if (!route) {
      return { exitCode: 127, success: false, stdout: "", stderr: `no fake route: ${key}`, durationMs: 0 };
    }
    const reply = await route(argv);
    if (reply instanceof Error) {
      throw reply instanceof CadencrError ? reply : new CadencrError("INTERNAL", reply.message);
    }
    return {
      exitCode: reply.exitCode,
      success: reply.exitCode === 0,
      stdout: reply.stdout ?? "",
      stderr: reply.stderr ?? "",
      durationMs: 1,
    };
  });
  return { host, client, calls };
}
