import { useEffect, useRef, useState } from "react";
import { Button, EmptyState, Input } from "@cadencr/tab-kit";
import { t, type Lang } from "./i18n";
import { StenoError, type Steno } from "./steno";
import type { MeetingItem, MeetingPage, SearchMeeting, SearchResult } from "./types";

const PAGE_SIZE = 50;
const DEBOUNCE_MS = 300;

const pad = (n: number) => String(n).padStart(2, "0");

/** `dd/MM HH:mm` in local time, formatted by hand so it does not depend on the locale. */
function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function errorText(e: unknown): string {
  if (e instanceof StenoError && e.failure.kind === "failed") return e.failure.message;
  return e instanceof Error ? e.message : String(e);
}

interface Props {
  steno: Steno;
  lang: Lang;
  onOpen: (id: string) => void;
  /** Controlled search text; when absent the component keeps its own. */
  query?: string;
  onQueryChange?: (query: string) => void;
}

export function MeetingList({ steno, lang, onOpen, query: controlled, onQueryChange }: Props) {
  const [own, setOwn] = useState("");
  const query = controlled ?? own;
  const setQuery = (q: string) => {
    setOwn(q);
    onQueryChange?.(q);
  };

  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState(query.trim());
  const [results, setResults] = useState<SearchMeeting[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const page = await steno.call<MeetingPage>("list_meetings", { limit: PAGE_SIZE, offset: 0 });
        if (!alive) return;
        setMeetings(page.meetings);
        setNextOffset(page.next_offset);
        setListError(null);
      } catch (e) {
        if (alive) setListError(errorText(e));
      } finally {
        if (alive) setLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [steno]);

  // Debounce the text that triggers a search.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === "") {
      setSearchText("");
      return;
    }
    const id = setTimeout(() => setSearchText(trimmed), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (searchText === "") {
      setResults(null);
      setSearchError(null);
      return;
    }
    let alive = true; // A newer query turns this off, so a late answer is ignored.
    void (async () => {
      try {
        const found = await steno.call<SearchResult>("search_meetings", { query: searchText });
        if (!alive) return;
        setResults(found.meetings);
        setSearchError(null);
      } catch (e) {
        if (!alive) return;
        setResults([]);
        setSearchError(errorText(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [steno, searchText]);

  const moreRef = useRef(false);
  const showMore = async () => {
    if (nextOffset === null || moreRef.current) return;
    moreRef.current = true;
    setLoadingMore(true);
    try {
      const page = await steno.call<MeetingPage>("list_meetings", { limit: PAGE_SIZE, offset: nextOffset });
      setMeetings((m) => [...m, ...page.meetings]);
      setNextOffset(page.next_offset);
      setListError(null);
    } catch (e) {
      setListError(errorText(e));
    } finally {
      moreRef.current = false;
      setLoadingMore(false);
    }
  };

  const searching = query.trim() !== "";
  const error = searching ? searchError : listError;

  const row = (id: string, title: string, startedAt: string, extra: string, snippet?: string) => (
    <li key={id}>
      <button
        type="button"
        className="flex w-full flex-col gap-0.5 rounded-md px-2 py-2 text-left hover:bg-accent"
        onClick={() => onOpen(id)}
      >
        <span className="flex items-baseline gap-2 text-sm">
          <span className="shrink-0 text-muted-foreground">{formatDate(startedAt)}</span>
          <span className="font-medium text-foreground">{title}</span>
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">{extra}</span>
        </span>
        {snippet ? <span className="text-xs text-muted-foreground">{snippet}</span> : null}
      </button>
    </li>
  );

  const items = searching ? (results ?? []) : meetings;
  const ready = searching ? results !== null || searchError !== null : loaded;

  return (
    <div className="flex flex-col gap-2 p-3">
      <Input value={query} placeholder={t(lang, "Rechercher…")} onChange={(e) => setQuery(e.target.value)} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ready && items.length === 0 && !error ? <EmptyState title={t(lang, "Aucune réunion")} /> : null}
      <ul className="flex flex-col">
        {searching
          ? (results ?? []).map((m) => row(m.id, m.title, m.started_at, "", m.snippet))
          : meetings.map((m) => row(m.id, m.title, m.started_at, m.has_report ? t(lang, "compte rendu") : "—"))}
      </ul>
      {!searching && nextOffset !== null ? (
        <Button variant="outline" disabled={loadingMore} onClick={() => void showMore()}>
          {t(lang, "Afficher plus")}
        </Button>
      ) : null}
    </div>
  );
}
