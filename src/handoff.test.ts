import { describe, expect, it } from "vitest";
import { handoffRequest } from "./handoff";

const meeting = { id: "2026-12-15-1030-point-atlas", title: "Point d'équipe Atlas" };

describe("handoffRequest", () => {
  it("returns the French request", () => {
    expect(handoffRequest("fr", meeting)).toBe(
      "Avec le serveur MCP steno, lis le compte rendu et la transcription de la réunion « Point d'équipe Atlas » (id 2026-12-15-1030-point-atlas) et approfondis-le pour ce projet : ce qui touche le code, les questions ouvertes, les prochaines étapes.",
    );
  });

  it("returns the English request", () => {
    expect(handoffRequest("en", meeting)).toBe(
      'Using the steno MCP server, read the summary and the transcript of the meeting "Point d\'équipe Atlas" (id 2026-12-15-1030-point-atlas) and go further on it for this project: what touches the code, the open questions, the next steps.',
    );
  });

  it("handoff_title_on_one_line", () => {
    const out = handoffRequest("en", { id: "x", title: "Point\nAtlas\r\nsuite" });
    expect(out).not.toMatch(/[\r\n]/);
    expect(out).toContain('"Point Atlas suite"');
  });
});
