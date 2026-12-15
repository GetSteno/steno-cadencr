import type { Lang } from "./i18n";

/** The request to copy into the conversation, so the agent reads the meeting through Sténo's MCP server. */
export function handoffRequest(l: Lang, m: { id: string; title: string }): string {
  const title = m.title.replace(/\s*[\r\n]+\s*/g, " ").trim();
  if (l === "fr") {
    return `Avec le serveur MCP steno, lis le compte rendu et la transcription de la réunion « ${title} » (id ${m.id}) et approfondis-le pour ce projet : ce qui touche le code, les questions ouvertes, les prochaines étapes.`;
  }
  return `Using the steno MCP server, read the summary and the transcript of the meeting "${title}" (id ${m.id}) and go further on it for this project: what touches the code, the open questions, the next steps.`;
}
