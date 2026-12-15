import { useCallback, useEffect, useRef, useState } from "react";
import type { CadencrClient } from "@cadencr/tab-sdk";
import { StenoError, type Steno } from "./steno";
import type { ListenState } from "./types";

export const POLL_MS = 5_000;

export type ListeningClient = Pick<CadencrClient, "visible" | "onVisibilityChange">;

export interface Listening {
  state: ListenState | null;
  busy: boolean;
  error: StenoError | null;
  start(o: { title?: string; projectId?: number }): Promise<void>;
  stop(): Promise<void>;
}

function asStenoError(e: unknown): StenoError {
  return e instanceof StenoError ? e : new StenoError({ kind: "failed", message: String(e) });
}

/**
 * The listening state, refreshed every 5 s while the tab is visible (and at
 * once when it becomes visible). Start and stop only run from a call to
 * `start()` or `stop()`, never from here.
 */
export function useListening(steno: Steno, client: ListeningClient): Listening {
  const [state, setState] = useState<ListenState | null>(null);
  const [busy, setBusy] = useState(false);
  const [pollError, setPollError] = useState<StenoError | null>(null);
  // Set by a failed start or stop; only the next click clears it.
  const [actionError, setActionError] = useState<StenoError | null>(null);
  const busyRef = useRef(false);
  const seq = useRef(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  const refresh = useCallback(async (): Promise<void> => {
    // A slow `steno` must not pile up reads behind the shared command slots.
    if (inFlight.current) return;
    inFlight.current = true;
    const mine = ++seq.current;
    try {
      const next = await steno.listenStatus();
      if (mounted.current && mine === seq.current) {
        setState(next);
        setPollError(null);
      }
    } catch (e) {
      if (mounted.current && mine === seq.current) setPollError(asStenoError(e));
    } finally {
      inFlight.current = false;
    }
  }, [steno]);

  useEffect(() => {
    mounted.current = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = () => {
      if (!busyRef.current) void refresh();
    };
    const begin = () => {
      if (timer !== undefined) return;
      tick();
      timer = setInterval(tick, POLL_MS);
    };
    const end = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    if (client.visible) begin();
    const off = client.onVisibilityChange((visible) => (visible ? begin() : end()));
    return () => {
      mounted.current = false;
      off();
      end();
    };
  }, [client, refresh]);

  const act = useCallback(
    async (run: () => Promise<void>): Promise<void> => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setActionError(null);
      try {
        await run();
      } catch (e) {
        if (mounted.current) setActionError(asStenoError(e));
      }
      try {
        const next = await steno.listenStatus();
        seq.current++;
        if (mounted.current) setState(next);
      } catch {
        // The state stays as it was; the next poll tries again.
      } finally {
        busyRef.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [steno],
  );

  const start = useCallback((o: { title?: string; projectId?: number }) => act(() => steno.listenStart(o)), [act, steno]);
  const stop = useCallback(() => act(() => steno.listenStop()), [act, steno]);

  return { state, busy, error: actionError ?? pollError, start, stop };
}
