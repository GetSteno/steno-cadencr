import { t, type Lang } from "./i18n";
import { StenoError } from "./steno";

/** A short, user-facing line for a failed `steno` call. */
export function errorText(lang: Lang, e: unknown): string {
  if (e instanceof StenoError) {
    if (e.failure.kind === "missing") return t(lang, "Sténo est introuvable");
    if (e.failure.kind === "outdated") return t(lang, "Mettez Sténo à jour");
    if (e.failure.kind === "failed") return e.failure.message;
  }
  return e instanceof Error ? e.message : String(e);
}
