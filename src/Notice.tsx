import { Button } from "@cadencr/tab-kit";
import { t, type Lang } from "./i18n";
import { richText } from "./richText";

export type NoticeKind = "missing" | "outdated";

interface Props {
  kind: NoticeKind;
  lang: Lang;
  onRetry: () => void;
  onInstall: () => void;
}

/** Shown instead of the screens when `steno` is absent or too old. */
export function Notice({ kind, lang, onRetry, onInstall }: Props) {
  const title = kind === "missing" ? "Sténo est introuvable" : "Mettez Sténo à jour";
  const body =
    kind === "missing"
      ? "Installez Sténo, puis ajoutez `~/.local/bin` à votre PATH et redémarrez CadencR."
      : "Cet onglet a besoin d'une version plus récente de Sténo.";
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-4">
      <h1 className="text-base font-semibold">{t(lang, title)}</h1>
      <p>{richText(t(lang, body))}</p>
      <p>
        <button type="button" onClick={onInstall} className="underline">
          {t(lang, "Instructions d'installation")}
        </button>
      </p>
      <Button onClick={onRetry}>{t(lang, "Réessayer")}</Button>
    </div>
  );
}
