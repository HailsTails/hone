import { describe, expect, it } from "vitest";

import { isClauseId, isDisciplineId, isEngineId, isRuleSetName } from "./identifiers.ts";

describe("isRuleSetName", () => {
  it.each(["team", "team-a", "a1"])("accepts %j", (text) => {
    const accepted = isRuleSetName(text);

    expect(accepted).toBe(true);
  });

  it.each(["", "Team", "1a", "team_a", "team/a"])("refuses %j", (text) => {
    const refused = isRuleSetName(text);

    expect(refused).toBe(false);
  });
});

describe("isDisciplineId", () => {
  it.each(["CD-14", "CD-14a", "ABCD-1"])("accepts %j", (text) => {
    const accepted = isDisciplineId(text);

    expect(accepted).toBe(true);
  });

  it.each(["", "cd-14", "C-1", "ABCDE-1", "CD-", "CD-1ab"])("refuses %j", (text) => {
    const refused = isDisciplineId(text);

    expect(refused).toBe(false);
  });
});

describe("isClauseId", () => {
  it.each(["class-syntax", "a", "cast-expressions2"])("accepts %j", (text) => {
    const accepted = isClauseId(text);

    expect(accepted).toBe(true);
  });

  it.each(["", "Class", "2fast", "class syntax", "class_syntax"])("refuses %j", (text) => {
    const refused = isClauseId(text);

    expect(refused).toBe(false);
  });
});

describe("isEngineId", () => {
  it.each(["walker", "eslint", "oxlint"])("accepts %j", (text) => {
    const accepted = isEngineId(text);

    expect(accepted).toBe(true);
  });

  it.each(["", "biome", "ESLint", "typescript-eslint"])("refuses %j", (text) => {
    const refused = isEngineId(text);

    expect(refused).toBe(false);
  });
});
