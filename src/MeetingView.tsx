import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Button } from "@cadencr/tab-kit";
import { errorText } from "./errorText";
import { formatDate } from "./format";
import { handoffRequest } from "./handoff";
import { t, type Lang } from "./i18n";
import { richText } from "./richText";
import type { Steno } from "./steno";
import type { MeetingDetail, Report, TranscriptPage, TranscriptSegment } from "./types";

const TRANSCRIPT_PAGE = 200;

interface Props {
  steno: Steno;
  lang: Lang;
  id: string;
  onBack: () => void;
}

type Loaded<T> = { value: T } | { error: string };

async function settle<T>(lang: Lang, p: Promise<T>): Promise<Loaded<T>> {
  try {
    return { value: await p };
  } catch (e) {
    return { error: errorText(lang, e) };
  }
}

const fetchPage = (steno: Steno, id: string, offset: number) =>
  steno.call<TranscriptPage>("get_transcript", { id, offset, limit: TRANSCRIPT_PAGE });

export function MeetingView({ steno, lang, id, onBack }: Props) {
  const [detail, setDetail] = useState<Loaded<MeetingDetail> | null>(null);
  const [report, setReport] = useState<Loaded<Report> | null>(null);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [transcriptLoaded, setTranscriptLoaded] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const moreRef = useRef(false);
  const tokenRef = useRef(0);

  useEffect(() => {
    let alive = true;
    tokenRef.current += 1;
    moreRef.current = false;
    setLoadingMore(false);
    setDetail(null);
    setReport(null);
    setSegments([]);
    setNextOffset(null);
    setTranscriptError(null);
    setTranscriptLoaded(false);
    void (async () => {
      const [d, r, p] = await Promise.all([
        settle(lang, steno.call<MeetingDetail>("get_meeting", { id })),
        settle(lang, steno.call<Report>("get_report", { id })),
        settle(lang, fetchPage(steno, id, 0)),
      ]);
      if (!alive) return;
      setDetail(d);
      setReport(r);
      if ("value" in p) {
        setSegments(p.value.segments);
        setNextOffset(p.value.next_offset);
      } else {
        setTranscriptError(p.error);
      }
      setTranscriptLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [steno, id, lang]);

  const showMore = async () => {
    if (nextOffset === null || moreRef.current) return;
    moreRef.current = true;
    setLoadingMore(true);
    const token = tokenRef.current;
    try {
      const p = await fetchPage(steno, id, nextOffset);
      if (token !== tokenRef.current) return;
      setSegments((s) => [...s, ...p.segments]);
      setNextOffset(p.next_offset);
      setTranscriptError(null);
    } catch (e) {
      if (token === tokenRef.current) setTranscriptError(errorText(lang, e));
    } finally {
      if (token === tokenRef.current) {
        moreRef.current = false;
        setLoadingMore(false);
      }
    }
  };

  const back = (
    <div>
      <Button variant="outline" onClick={onBack}>
        {t(lang, "Retour")}
      </Button>
    </div>
  );

  if (detail === null) {
    return (
      <div className="flex flex-col gap-3 p-3">
        {back}
        <p className="text-sm text-muted-foreground">{t(lang, "Chargement…")}</p>
      </div>
    );
  }
  if ("error" in detail) {
    return (
      <div className="flex flex-col gap-3 p-3">
        {back}
        <p role="status" className="text-sm text-destructive">{detail.error}</p>
      </div>
    );
  }

  const { meeting, speakers, decisions, actions } = detail.value;
  const names = new Map(speakers.flatMap((s) => (s.display_name ? [[s.label, s.display_name] as const] : [])));
  const participants = [...new Set(speakers.map((s) => s.display_name ?? s.label))];
  const request = handoffRequest(lang, { id: meeting.id, title: meeting.title });
  const heading = "text-sm font-semibold text-foreground";

  return (
    <div className="flex flex-col gap-4 p-3">
      {back}
      <header className="flex flex-col gap-1">
        <h1 className="text-base font-semibold text-foreground">{meeting.title}</h1>
        <span className="text-xs text-muted-foreground">{formatDate(meeting.started_at)}</span>
      </header>

      {participants.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className={heading}>{t(lang, "Participants")}</h2>
          <ul className="text-sm text-foreground">
            {participants.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {decisions.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className={heading}>{t(lang, "Décisions")}</h2>
          <ul className="text-sm text-foreground">
            {decisions.map((d) => (
              <li key={d.id}>{d.text}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {actions.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className={heading}>{t(lang, "Actions")}</h2>
          <ul className="text-sm text-foreground">
            {actions.map((a) => (
              <li key={a.id}>{[a.owner, a.text, a.due].filter((x) => x).join(" — ")}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-1">
        <h2 className={heading}>{t(lang, "Compte rendu")}</h2>
        {report === null ? null : "error" in report ? (
          <p role="status" className="text-sm text-destructive">{report.error}</p>
        ) : report.value.markdown ? (
          <div className="flex flex-col gap-2 text-sm text-foreground">
            <ReactMarkdown skipHtml components={{ img: () => null, a: ({ children }) => <span>{children}</span> }}>{report.value.markdown}</ReactMarkdown>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t(lang, "Pas encore de compte rendu")}</p>
        )}
      </section>

      <section className="flex flex-col gap-1">
        <h2 className={heading}>{t(lang, "Transcription")}</h2>
        <ul className="flex flex-col gap-1 text-sm text-foreground">
          {segments.map((s, i) => (
            <li key={i}>
              <span className="text-muted-foreground">{names.get(s.speaker) ?? s.speaker}</span> {s.text}
            </li>
          ))}
        </ul>
        {transcriptError ? <p role="status" className="text-sm text-destructive">{transcriptError}</p> : null}
        {transcriptLoaded && nextOffset !== null ? (
          <div>
            <Button variant="outline" disabled={loadingMore} onClick={() => void showMore()}>
              {t(lang, "Afficher la suite")}
            </Button>
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-1">
        <h2 className={heading}>{t(lang, "Aller plus loin avec l'agent")}</h2>
        <textarea
          aria-label={t(lang, "Aller plus loin avec l'agent")}
          readOnly
          rows={5}
          value={request}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded-md border border-border bg-background p-2 text-sm text-foreground"
        />
        <p className="text-xs text-muted-foreground">
          {t(lang, "Copiez cette demande (⌘C ou Ctrl+C) et collez-la dans la conversation.")}
        </p>
        <p className="text-xs text-muted-foreground">
          {richText(t(lang, "Si l'agent ne connaît pas Sténo : `steno skill install` dans un terminal."))}
        </p>
      </section>
    </div>
  );
}
