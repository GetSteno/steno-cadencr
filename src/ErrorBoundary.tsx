import { Component, type ReactNode } from "react";
import { Button } from "@cadencr/tab-kit";
import { t, type Lang } from "./i18n";

interface Props {
  lang: Lang;
  /** Called by "Retry": the parent remounts the screen. */
  onRetry: () => void;
  /** Present when a screen can go back to the list. */
  onBack?: () => void;
  children: ReactNode;
}

/** Shows a message instead of a blank tab when a screen gets an answer it cannot read. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { lang, onRetry, onBack } = this.props;
    return (
      <div className="flex flex-col items-start gap-3 p-3">
        <p role="status" className="text-sm text-destructive">
          {t(lang, "Une erreur inattendue est survenue.")}
        </p>
        <div className="flex gap-2">
          {onBack ? (
            <Button variant="outline" onClick={onBack}>
              {t(lang, "Retour")}
            </Button>
          ) : null}
          <Button onClick={onRetry}>{t(lang, "Réessayer")}</Button>
        </div>
      </div>
    );
  }
}
