import { describe, expect, it } from "vitest";

import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import {
  clauseIdSchema,
  disciplineIdSchema,
  engineIdSchema,
  versionOneEngineIdSchema,
  ruleSetIdentitySchema,
  ruleSetNameSchema,
  teamRuleSetSchema,
} from "./identifiers.ts";

describe("ruleSetNameSchema", () => {
  it.each(["probe", "team-rules", "r2"])("accepts %j", (text) => {
    expect(ruleSetNameSchema.safeParse(text).success).toBe(true);
  });

  it.each(["", "Probe", "2rules", "-rules", "team_rules", "team rules", "team/rules"])(
    "refuses %j",
    (text) => {
      expect(ruleSetNameSchema.safeParse(text).success).toBe(false);
    },
  );
});

describe("ruleSetIdentitySchema", () => {
  it.each<unknown>(["hone", { name: "acme" }])("accepts %j", (identity) => {
    expect(ruleSetIdentitySchema.safeParse(identity).success).toBe(true);
  });

  it.each<unknown>(["acme", { name: "hone" }, { name: "Acme" }, { name: "acme", extra: 1 }])(
    "refuses %j",
    (identity) => {
      expect(ruleSetIdentitySchema.safeParse(identity).success).toBe(false);
    },
  );
});

describe("teamRuleSetSchema", () => {
  it("reads a team's rule set as its identity", () => {
    const declared = { name: "acme" };

    const parsed = teamRuleSetSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: { name: ruleSetNameOf("acme") } });
  });

  it.each<unknown>([{ name: "hone" }, { name: "Acme" }, { name: "acme", extra: 1 }, "acme"])(
    "refuses %j",
    (declared) => {
      const parsed = teamRuleSetSchema.safeParse(declared);

      expect(parsed.success).toBe(false);
    },
  );
});

describe("disciplineIdSchema", () => {
  it.each(["CD-14", "CD-7a", "PD-1", "ABCD-123"])("accepts %j", (text) => {
    expect(disciplineIdSchema.safeParse(text).success).toBe(true);
  });

  it.each([
    "",
    "cd-14",
    "C-14",
    "ABCDE-1",
    "CD-",
    "CD14",
    "CD-14ab",
    "CD-14A",
    "CD-x",
    "CD-14#no-class-syntax",
  ])("refuses %j", (text) => {
    expect(disciplineIdSchema.safeParse(text).success).toBe(false);
  });
});

describe("clauseIdSchema", () => {
  it.each(["no-class-syntax", "no-tmp-files", "a1"])("accepts %j", (text) => {
    expect(clauseIdSchema.safeParse(text).success).toBe(true);
  });

  it.each(["", "No-class", "1st-clause", "-clause", "no_class", "no class", "no#class"])(
    "refuses %j",
    (text) => {
      expect(clauseIdSchema.safeParse(text).success).toBe(false);
    },
  );
});

describe("engineIdSchema", () => {
  it.each(["walker", "eslint", "oxlint"])("accepts %j", (text) => {
    expect(engineIdSchema.safeParse(text).success).toBe(true);
  });

  it.each(["", "ESLint", "not-run", "not-adopted", "audit/ts"])("refuses %j", (text) => {
    expect(engineIdSchema.safeParse(text).success).toBe(false);
  });
});

describe("versionOneEngineIdSchema", () => {
  it("refuses the version two Oxlint mechanism", () => {
    const parsed = versionOneEngineIdSchema.safeParse("oxlint");

    expect(parsed.success).toBe(false);
  });
});
