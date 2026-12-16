import { useEffect, useState } from "react";
import type { CadencrClient } from "@cadencr/tab-sdk";
import { Badge, Button, Input, Label } from "@cadencr/tab-kit";
import { errorText } from "./errorText";
import { t, type Lang } from "./i18n";
import { PROJECT_KEY, rememberedProject } from "./projectChoice";
import type { Steno } from "./steno";
import type { Project, ProjectList } from "./types";
import { useListening } from "./useListening";

type BarClient = Pick<CadencrClient, "visible" | "onVisibilityChange" | "context" | "onContextChange" | "storage">;

export function ListeningBar({ steno, client, lang }: { steno: Steno; client: BarClient; lang: Lang }) {
  const { state, busy, error, start, stop } = useListening(steno, client);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [featureName, setFeatureName] = useState(client.context.feature.name);

  useEffect(() => client.onContextChange((c) => setFeatureName(c.feature.name)), [client]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [list, saved] = await Promise.all([
          steno.call<ProjectList>("list_projects"),
          client.storage.get<number>(PROJECT_KEY),
        ]);
        if (!alive) return;
        const usable = list.projects.filter((p) => !p.archived);
        setProjects(usable);
        setProjectId(rememberedProject(usable, typeof saved === "number" ? saved : null));
      } catch {
        // No project menu: listening still works without a project.
      }
    })();
    return () => {
      alive = false;
    };
  }, [steno, client]);

  const choose = (value: string) => {
    const id = value === "" ? null : Number(value);
    setProjectId(id);
    void client.storage.set(PROJECT_KEY, id);
  };

  const listening = state?.listening === true;
  // The title is cleared once listening really began, and kept after a failure.
  useEffect(() => {
    if (listening) setTitle("");
  }, [listening]);

  const onStart = () => start({ title, projectId: projectId ?? undefined });
  const appClosed = state !== null && !state.app_running;
  const text = error ? errorText(lang, error) : "";
  const message = text.trim() !== "" ? text : null;

  return (
    <div className="flex flex-col gap-2 border-b border-border p-3">
      <div className="flex flex-wrap items-end gap-2">
        <Badge variant={listening ? "default" : "secondary"}>
          {t(lang, listening ? "Écoute en cours" : "Pas d'écoute")}
        </Badge>
        {listening ? (
          <Button variant="destructive" disabled={busy} onClick={() => void stop()}>
            {t(lang, "Arrêter")}
          </Button>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <Label htmlFor="steno-title">{t(lang, "Titre de la réunion")}</Label>
              <Input
                id="steno-title"
                value={title}
                placeholder={featureName}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="steno-project">{t(lang, "Projet Sténo")}</Label>
              <select
                id="steno-project"
                className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                value={projectId === null ? "" : String(projectId)}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">{t(lang, "Aucun projet")}</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <Button disabled={busy || state === null || appClosed} onClick={() => void onStart()}>
              {t(lang, "Démarrer")}
            </Button>
          </>
        )}
      </div>
      {appClosed && !listening ? (
        <p className="text-sm text-muted-foreground">{t(lang, "Ouvrez Sténo pour démarrer l'écoute")}</p>
      ) : null}
      {message ? <p role="status" className="text-sm text-destructive">{message}</p> : null}
    </div>
  );
}
