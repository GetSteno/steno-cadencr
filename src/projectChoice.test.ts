import { describe, expect, it } from "vitest";
import { rememberedProject } from "./projectChoice";
import type { Project } from "./types";

const project = (id: number): Project => ({
  id,
  name: `P${id}`,
  archived: false,
  context: "",
  meeting_count: 0,
  open_actions: 0,
  last_meeting_at: null,
  next_meeting_at: null,
});

describe("rememberedProject", () => {
  it("returns the saved id when listed", () => {
    expect(rememberedProject([project(1), project(2)], 2)).toBe(2);
  });
  it("returns null when the project is gone", () => {
    expect(rememberedProject([project(1)], 7)).toBeNull();
  });
  it("returns null when nothing was saved", () => {
    expect(rememberedProject([project(1)], null)).toBeNull();
  });
});
