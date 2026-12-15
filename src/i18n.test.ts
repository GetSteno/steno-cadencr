import { describe, expect, it } from "vitest";
import { STRINGS, lang, t } from "./i18n";

describe("lang", () => {
  it("returns fr for French locales, case-insensitively", () => {
    expect(lang("fr-FR")).toBe("fr");
    expect(lang("FR")).toBe("fr");
  });

  it("returns en otherwise", () => {
    expect(lang("en-US")).toBe("en");
    expect(lang("de")).toBe("en");
    expect(lang(undefined)).toBe("en");
  });
});

describe("t", () => {
  it("has a non-empty English value for every key", () => {
    for (const [fr, en] of Object.entries(STRINGS)) {
      expect(fr.length).toBeGreaterThan(0);
      expect(en.length).toBeGreaterThan(0);
    }
  });

  it("returns the French text itself, or its English translation", () => {
    expect(t("fr", "Arrêter")).toBe("Arrêter");
    expect(t("en", "Arrêter")).toBe("Stop");
  });
});
