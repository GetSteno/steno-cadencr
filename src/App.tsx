import { useCallback, useEffect, useMemo, useState } from "react";
import { lang as detectLang, type Lang } from "./i18n";
import { ListeningBar } from "./ListeningBar";
import { MeetingList } from "./MeetingList";
import { MeetingView } from "./MeetingView";
import { Notice, type NoticeKind } from "./Notice";
import { createSteno, StenoError } from "./steno";

type Client = Parameters<typeof createSteno>[0] & Parameters<typeof ListeningBar>[0]["client"];

type Check = { state: "checking" } | { state: "ok" } | { state: "notice"; kind: NoticeKind };

export function App({ client, lang }: { client: Client; lang?: Lang }) {
  const l = lang ?? detectLang(navigator.language);
  const steno = useMemo(() => createSteno(client), [client]);
  const [check, setCheck] = useState<Check>({ state: "checking" });
  const [attempt, setAttempt] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    steno.listenStatus().then(
      () => alive && setCheck({ state: "ok" }),
      (e: unknown) => {
        if (!alive) return;
        const kind = e instanceof StenoError ? e.failure.kind : null;
        // Any other failure: the screens show their own errors.
        setCheck(kind === "missing" || kind === "outdated" ? { state: "notice", kind } : { state: "ok" });
      },
    );
    return () => {
      alive = false;
    };
  }, [steno, attempt]);

  const retry = useCallback(() => {
    setCheck({ state: "checking" });
    setAttempt((n) => n + 1);
  }, []);

  if (check.state === "checking") return null;
  if (check.state === "notice") return <Notice kind={check.kind} lang={l} onRetry={retry} />;

  return (
    <div className="flex flex-col gap-3 p-3">
      <ListeningBar steno={steno} client={client} lang={l} />
      {openId === null ? (
        <MeetingList steno={steno} lang={l} onOpen={setOpenId} query={query} onQueryChange={setQuery} />
      ) : (
        <MeetingView steno={steno} lang={l} id={openId} onBack={() => setOpenId(null)} />
      )}
    </div>
  );
}
