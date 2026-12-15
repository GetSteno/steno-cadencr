export type Lang = "fr" | "en";

/** French is the source text; each key maps to its English translation. */
export const STRINGS = {
  "Écoute en cours": "Listening",
  "Pas d'écoute": "Not listening",
  "Titre de la réunion": "Meeting title",
  "Projet Sténo": "Sténo project",
  "Aucun projet": "No project",
  "Démarrer": "Start",
  "Arrêter": "Stop",
  "Ouvrez Sténo pour démarrer l'écoute": "Open Sténo to start listening",
  "Rechercher…": "Search…",
  "compte rendu": "summary",
  "Aucune réunion": "No meetings",
  "Afficher plus": "Show more",
  "Retour": "Back",
  "Participants": "Participants",
  "Décisions": "Decisions",
  "Actions": "Actions",
  "Compte rendu": "Summary",
  "Pas encore de compte rendu": "No summary yet",
  "Transcription": "Transcript",
  "Afficher la suite": "Show more of the transcript",
  "Aller plus loin avec l'agent": "Go further with the agent",
  "Copiez cette demande (⌘C ou Ctrl+C) et collez-la dans la conversation.":
    "Copy this request (⌘C or Ctrl+C) and paste it in the conversation.",
  "Si l'agent ne connaît pas Sténo : `steno skill install` dans un terminal.":
    "If the agent does not know Sténo: `steno skill install` in a terminal.",
  "Sténo est introuvable": "Sténo was not found",
  "Installez Sténo, puis ajoutez `~/.local/bin` à votre PATH et redémarrez CadencR.":
    "Install Sténo, then add `~/.local/bin` to your PATH and restart CadencR.",
  "Mettez Sténo à jour": "Update Sténo",
  "Cet onglet a besoin d'une version plus récente de Sténo.":
    "This tab needs a newer version of Sténo.",
  "Réessayer": "Retry",
  "Instructions d'installation": "Installation instructions",
  "Chargement…": "Loading…",
  "Une erreur inattendue est survenue.": "Something unexpected happened.",
} as const;

export function lang(navigatorLanguage?: string): Lang {
  return navigatorLanguage?.toLowerCase().startsWith("fr") ? "fr" : "en";
}

export function t(l: Lang, fr: keyof typeof STRINGS): string {
  return l === "fr" ? fr : STRINGS[fr];
}
