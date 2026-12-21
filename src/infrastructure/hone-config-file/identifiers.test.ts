import { describe, expect, it } from "vitest";

import {
  clauseIdSchema,
  declaredRuleSetNamesSchema,
  disciplineIdSchema,
  engineIdSchema,
  ruleSetIdentitySchema,
  ruleSetNameSchema,
  teamRuleSetSchema,
} from "./identifiers.ts";

describe("ruleSetNameSchema", () => {
  it.each(["probe", "team-rules", "r2"])("accepts %j", (text) => {
    const parsed = ruleSetNameSchema.safeParse(text);

    expect(parsed).toEqual({ success: true, data: text });
  });

  it.each(["", "Probe", "2rules", "-rules", "team_rules", "team rules", "team/rules"])(
    "refuses %j",
    (text) => {
      const parsed = ruleSetNameSchema.safeParse(text);

      expect(parsed.success).toBe(false);
    },
  );
});

describe("ruleSetIdentitySchema", () => {
  it.each<unknown>(["hone", { name: "acme" }])("accepts %j", (identity) => {
    const parsed = ruleSetIdentitySchema.safeParse(identity);

    expect(parsed).toEqual({ success: true, data: identity });
  });

  it.each<unknown>([
    "acme",
    { name: "hone" },
    { name: "hone-web" },
    { name: "Acme" },
    { name: "acme", extra: 1 },
  ])("refuses %j", (identity) => {
    const parsed = ruleSetIdentitySchema.safeParse(identity);

    expect(parsed.success).toBe(false);
  });
});

describe("teamRuleSetSchema", () => {
  it("reads a team's rule set as its identity", () => {
    const declared = { name: "acme" };

    const parsed = teamRuleSetSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: { name: "acme" } });
  });

  it.each<unknown>([{ name: "hone" }, { name: "Acme" }, { name: "acme", extra: 1 }, "acme"])(
    "refuses %j",
    (declared) => {
      const parsed = teamRuleSetSchema.safeParse(declared);

      expect(parsed.success).toBe(false);
    },
  );
});

describe("declaredRuleSetNamesSchema", () => {
  it("reads every declared name, whatever else the document holds", () => {
    const document = { version: 9, ruleSets: { "hone-web": "tools/web", acme: 1 } };

    const names = declaredRuleSetNamesSchema.parse(document);

    expect(names).toEqual(["hone-web", "acme"]);
  });

  it.each<unknown>([undefined, "text", {}, { ruleSets: ["acme"] }])(
    "reads no name from %j, which declares none",
    (document) => {
      const names = declaredRuleSetNamesSchema.parse(document);

      expect(names).toEqual([]);
    },
  );
});

describe("disciplineIdSchema", () => {
  it.each(["CD-14", "CD-7a", "PD-1", "ABCD-123"])("accepts %j", (text) => {
    const parsed = disciplineIdSchema.safeParse(text);

    expect(parsed).toEqual({ success: true, data: text });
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
    const parsed = disciplineIdSchema.safeParse(text);

    expect(parsed.success).toBe(false);
  });
});

describe("clauseIdSchema", () => {
  it.each(["no-class-syntax", "no-tmp-files", "a1"])("accepts %j", (text) => {
    const parsed = clauseIdSchema.safeParse(text);

    expect(parsed).toEqual({ success: true, data: text });
  });

  it.each(["", "No-class", "1st-clause", "-clause", "no_class", "no class", "no#class"])(
    "refuses %j",
    (text) => {
      const parsed = clauseIdSchema.safeParse(text);

      expect(parsed.success).toBe(false);
    },
  );
});

describe("engineIdSchema", () => {
  it.each(["walker", "eslint", "oxlint"])("accepts %j", (text) => {
    const parsed = engineIdSchema.safeParse(text);

    expect(parsed).toEqual({ success: true, data: text });
  });

  it.each(["", "ESLint", "not-run", "not-adopted", "audit/ts"])("refuses %j", (text) => {
    const parsed = engineIdSchema.safeParse(text);

    expect(parsed.success).toBe(false);
  });
});
