import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../content-files/document-fields.ts";
import {
  declaredRuleSetNamesSchema,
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

  it("names the form that text of another shape breaks", () => {
    const read = readDocumentFields({ schema: ruleSetNameSchema, document: "My Rules" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "rule-set-name" },
        },
      ],
    });
  });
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

  it("names the form that text of another shape breaks", () => {
    const read = readDocumentFields({ schema: teamRuleSetSchema, document: { name: "Acme" } });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["name"],
          refusal: { kind: "text-misformed", form: "rule-set-name" },
        },
      ],
    });
  });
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
