import type { Project } from "./types";

export const PROJECT_KEY = "stenoProjectId";

/** The saved project id, only when that project is still listed. */
export function rememberedProject(projects: Project[], saved: number | null): number | null {
  return saved !== null && projects.some((p) => p.id === saved) ? saved : null;
}
