import { assert, describe, expect, it } from "vitest";

import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { runSettingsOf, createSelectionFile, createStatedSettings } from "./selection-file.ts";

describe("createSelectionFile reading the selection", () => {
  it("reads a shared and a named clause with their rule sets and mechanisms, and the defaults of every key it leaves out", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noTmpFiles = createClauseAddress("team/TM-1#no-tmp-files");
    assert(noTmpFiles.outcome === "ok");
    const document = {
      version: 1,
      ruleSets: { team: "team-rules" },
      clauses: { "CD-14#class-syntax": "walker", "team/TM-1#no-tmp-files": "walker" },
    };
    const clauses = createMemberClauseIndex({
      members: [
        { clause: classSyntax.value, choice: { state: "run", mechanism: "walker" } },
        { clause: noTmpFiles.value, choice: { state: "run", mechanism: "walker" } },
      ],
    });
    const clauseSettings = createMemberClauseIndex({ members: [] });

    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file).toEqual({
      outcome: "ok",
      value: {
        version: 1,
        ruleSets: [["team", { location: "folder", path: "team-rules" }]],
        clauses,
        exclude: [],
        eslintConfigRoots: [],
        fileExceptionWhyChains: "required",
        reportOutput: "full",
        assessment: { forfeiture: "this-run" },
        clauseSettings,
        checkEditions: "pinned",
      },
    });
  });

  it("reads a hone-prefixed clause, a rule set rooted at ., the not-run and not-adopted states and each key it is given", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const abstractSyntax = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntax.outcome === "ok");
    const decoratorSyntax = createClauseAddress("CD-14#decorator-syntax");
    assert(decoratorSyntax.outcome === "ok");
    const document = {
      version: 1,
      ruleSets: { team: "." },
      clauses: {
        "hone/CD-14#class-syntax": "walker",
        "CD-14#abstract-syntax": "not-run",
        "CD-14#decorator-syntax": "not-adopted",
      },
      exclude: ["vendor", "src/generated.ts"],
      eslintConfigLookup: "repository-root",
      eslintConfigRoots: ["packages/a", "apps/web"],
      fileExceptionWhyChains: "optional",
      reportOutput: "counts",
      assessment: { forfeiture: "elsewhere" },
      clauseSettings: { "hone/CD-14#class-syntax": { style: "strict" } },
      checkEditions: "latest",
    };
    const clauses = createMemberClauseIndex({
      members: [
        { clause: classSyntax.value, choice: { state: "run", mechanism: "walker" } },
        { clause: abstractSyntax.value, choice: { state: "not-run" } },
        { clause: decoratorSyntax.value, choice: { state: "not-adopted" } },
      ],
    });
    const clauseSettings = createMemberClauseIndex({
      members: [{ clause: classSyntax.value, values: { style: "strict" } }],
    });

    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file).toEqual({
      outcome: "ok",
      value: {
        version: 1,
        ruleSets: [["team", { location: "repo-root" }]],
        clauses,
        exclude: ["vendor", "src/generated.ts"],
        eslintConfigLookup: "repository-root",
        eslintConfigRoots: ["packages/a", "apps/web"],
        fileExceptionWhyChains: "optional",
        reportOutput: "counts",
        assessment: { forfeiture: "elsewhere" },
        clauseSettings,
        checkEditions: "latest",
      },
    });
  });

  it.each([
    {
      name: "a team rule-set name that only starts with the letters hone",
      ruleSets: { honeycomb: "team-rules" },
    },
    {
      name: "declared rule-set names that merely share leading letters",
      ruleSets: { acme: "acme-rules", acmeco: "co-rules" },
    },
    { name: "the rule-set name shared as a team's own", ruleSets: { shared: "team-rules" } },
    { name: "debt as a team's own rule-set name", ruleSets: { debt: "team-rules" } },
  ])("accepts $name", ({ ruleSets }) => {
    const document = { version: 1, ruleSets, clauses: {} };

    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file.outcome).toBe("ok");
  });
});

describe("createSelectionFile refusing a malformed selection", () => {
  it.each([
    {
      name: "an explicit undefined lookup",
      document: { version: 1, ruleSets: {}, clauses: {}, eslintConfigLookup: undefined },
      faults: [
        { kind: "field-refused", path: ["eslintConfigLookup"], refusal: { kind: "missing" } },
      ],
    },
    {
      name: "an extra top-level key",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        mechanisms: {},
      },
      faults: [
        { kind: "field-refused", path: ["mechanisms"], refusal: { kind: "key-not-allowed" } },
      ],
    },
    {
      name: "a clauses key that is not a clause address",
      document: { version: 1, ruleSets: {}, clauses: { "CD-14 class-syntax": "walker" } },
      faults: [
        {
          kind: "field-refused",
          path: ["clauses", "CD-14 class-syntax"],
          refusal: { kind: "text-misformed", form: "clause-address" },
        },
      ],
    },
    {
      name: "a ruleSets key the rule-set name schema refuses",
      document: { version: 1, ruleSets: { "team rules": "team-rules" }, clauses: {} },
      faults: [
        {
          kind: "field-refused",
          path: ["ruleSets", "team rules"],
          refusal: { kind: "text-misformed", form: "rule-set-name" },
        },
      ],
    },
    {
      name: "a ruleSets value that is not a string",
      document: { version: 1, ruleSets: { team: 7 }, clauses: {} },
      faults: [
        {
          kind: "field-refused",
          path: ["ruleSets", "team"],
          refusal: { kind: "wrong-type", type: "string" },
        },
      ],
    },
    {
      name: "a ruleSets value written with a backslash",
      document: { version: 1, ruleSets: { team: "tools\\disciplines" }, clauses: {} },
      faults: [
        {
          kind: "field-refused",
          path: ["ruleSets", "team"],
          refusal: { kind: "text-misformed", form: "rule-set-location" },
        },
      ],
    },
    {
      name: "an absolute ruleSets value",
      document: { version: 1, ruleSets: { team: "/abs" }, clauses: {} },
      faults: [
        {
          kind: "field-refused",
          path: ["ruleSets", "team"],
          refusal: { kind: "text-misformed", form: "rule-set-location" },
        },
      ],
    },
    {
      name: "a clauses value that is neither a mechanism id nor a clause state",
      document: { version: 1, ruleSets: {}, clauses: { "CD-14#class-syntax": "Walker" } },
      faults: [
        {
          kind: "field-refused",
          path: ["clauses", "CD-14#class-syntax"],
          refusal: { kind: "text-misformed", form: "check-state" },
        },
      ],
    },
    {
      name: "file exception why-chains other than required or optional",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        fileExceptionWhyChains: "off",
      },
      faults: [
        {
          kind: "field-refused",
          path: ["fileExceptionWhyChains"],
          refusal: { kind: "value-not-allowed", allowed: ["required", "optional"] },
        },
      ],
    },
    {
      name: "an ESLint config root that is not a repository path",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        eslintConfigRoots: ["../outside"],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["eslintConfigRoots", 0],
          refusal: { kind: "text-misformed", form: "repo-path" },
        },
      ],
    },
    {
      name: "an excluded path that is not a repository path",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        exclude: ["../outside"],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["exclude", 0],
          refusal: { kind: "text-misformed", form: "repo-path" },
        },
      ],
    },
    {
      name: "an excluded glob",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        exclude: ["src/**/generated"],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["exclude", 0],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    },
    {
      name: "a checkEditions value it does not know",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        checkEditions: "newest",
      },
      faults: [
        {
          kind: "field-refused",
          path: ["checkEditions"],
          refusal: { kind: "value-not-allowed", allowed: ["pinned", "latest"] },
        },
      ],
    },
    {
      name: "an ESLint config root that is a glob",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        eslintConfigRoots: ["packages/*"],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["eslintConfigRoots", 0],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    },
    {
      name: "an excluded absolute glob, refused as a repository path and as a glob",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        exclude: ["/a*"],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["exclude", 0],
          refusal: { kind: "text-misformed", form: "repo-path" },
        },
        {
          kind: "field-refused",
          path: ["exclude", 0],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    },
    {
      name: "one clause given settings twice, bare and hone-prefixed",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        clauseSettings: {
          "CD-14#class-syntax": { style: "plain" },
          "hone/CD-14#class-syntax": { style: "strict" },
        },
      },
      faults: [
        {
          kind: "clause-settings-given-twice",
          clause: { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" },
        },
      ],
    },
    {
      name: "clauseSettings keyed by no clause address",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        clauseSettings: { "CD-14 class-syntax": { limit: 1 } },
      },
      faults: [
        {
          kind: "field-refused",
          path: ["clauseSettings", "CD-14 class-syntax"],
          refusal: { kind: "text-misformed", form: "clause-address" },
        },
      ],
    },
    {
      name: "clauseSettings for a clause the file does not select",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        clauseSettings: { "CD-14#decorator-syntax": { limit: 1 } },
      },
      faults: [
        {
          kind: "settings-of-unrun-clause",
          clause: { ruleSet: "hone", discipline: "CD-14", clause: "decorator-syntax" },
          listing: "unlisted",
        },
      ],
    },
    {
      name: "settings that are not an object",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        clauseSettings: { "CD-14#class-syntax": ["Widget"] },
      },
      faults: [
        {
          kind: "field-refused",
          path: ["clauseSettings", "CD-14#class-syntax"],
          refusal: { kind: "wrong-type", type: "object" },
        },
      ],
    },
    {
      name: "clauseSettings for a not-adopted clause",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "not-adopted", "CD-14#abstract-syntax": "walker" },
        clauseSettings: { "CD-14#class-syntax": { style: "strict" } },
      },
      faults: [
        {
          kind: "settings-of-unrun-clause",
          clause: { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" },
          listing: "not-adopted",
        },
      ],
    },
    {
      name: "clauseSettings for a not-run clause",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "not-run", "CD-14#abstract-syntax": "walker" },
        clauseSettings: { "CD-14#class-syntax": { style: "strict" } },
      },
      faults: [
        {
          kind: "settings-of-unrun-clause",
          clause: { ruleSet: "hone", discipline: "CD-14", clause: "class-syntax" },
          listing: "not-run",
        },
      ],
    },
    {
      name: "a report output that is not one of the four",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        reportOutput: "summary",
      },
      faults: [
        {
          kind: "field-refused",
          path: ["reportOutput"],
          refusal: {
            kind: "value-not-allowed",
            allowed: ["full", "failures-only", "counts", "verdict-only"],
          },
        },
      ],
    },
    {
      name: "a report output of null",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        reportOutput: null,
      },
      faults: [
        {
          kind: "field-refused",
          path: ["reportOutput"],
          refusal: {
            kind: "value-not-allowed",
            allowed: ["full", "failures-only", "counts", "verdict-only"],
          },
        },
      ],
    },
    {
      name: "a report output that is a number",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        reportOutput: 3,
      },
      faults: [
        {
          kind: "field-refused",
          path: ["reportOutput"],
          refusal: {
            kind: "value-not-allowed",
            allowed: ["full", "failures-only", "counts", "verdict-only"],
          },
        },
      ],
    },
    {
      name: "a report output that is a list",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        reportOutput: ["full"],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["reportOutput"],
          refusal: {
            kind: "value-not-allowed",
            allowed: ["full", "failures-only", "counts", "verdict-only"],
          },
        },
      ],
    },
    {
      name: "an eslint assessment, which is not built",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        assessment: { eslint: { evidence: "results-file", paths: ["reports/eslint.json"] } },
      },
      faults: [{ kind: "assessment-unknown", concern: "eslint", taken: ["forfeiture"] }],
    },
    {
      name: "the removed waivedClauses assessment",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        assessment: { waivedClauses: "not-run" },
      },
      faults: [{ kind: "waived-clauses-removed" }],
    },
    {
      name: "a forfeiture that is not one of the two",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        assessment: { forfeiture: "reported" },
      },
      faults: [
        {
          kind: "field-refused",
          path: ["assessment", "forfeiture"],
          refusal: { kind: "value-not-allowed", allowed: ["this-run", "elsewhere"] },
        },
      ],
    },
    {
      name: "an assessment that is a list",
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-14#class-syntax": "walker" },
        assessment: ["elsewhere"],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["assessment"],
          refusal: { kind: "wrong-type", type: "object" },
        },
      ],
    },
  ])("is file-malformed, naming why, for $name", ({ document, faults }) => {
    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/disciplines.json",
        detail: { kind: "version-one-settings", faults },
      },
    });
  });

  it("names each unbuilt assessment key, then the removed waivedClauses", () => {
    const document = {
      version: 1,
      ruleSets: {},
      clauses: { "CD-14#class-syntax": "walker" },
      assessment: { eslint: { evidence: "hone" }, waivedClauses: "not-run" },
    };

    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/disciplines.json",
        detail: {
          kind: "version-one-settings",
          faults: [
            { kind: "assessment-unknown", concern: "eslint", taken: ["forfeiture"] },
            { kind: "waived-clauses-removed" },
          ],
        },
      },
    });
  });
});

describe("createSelectionFile refusing a rule-set name or clause", () => {
  it.each([
    {
      name: "hone",
      ruleSets: { hone: "team-rules" },
      error: { kind: "reserved-rule-set-name", name: "hone" },
    },
    {
      name: "hone-extras",
      ruleSets: { "hone-extras": "team-rules" },
      error: { kind: "reserved-rule-set-name", name: "hone-extras" },
    },
    {
      name: "hone-",
      ruleSets: { "hone-": "team-rules" },
      error: { kind: "reserved-rule-set-name", name: "hone-" },
    },
    {
      name: "acme beside acme-x, naming both",
      ruleSets: { "acme-x": "x-rules", acme: "acme-rules" },
      error: { kind: "rule-set-name-collision", name: "acme", other: "acme-x" },
    },
  ])("refuses the rule-set name $name", ({ ruleSets, error }) => {
    const document = { version: 1, ruleSets, clauses: {} };

    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file).toEqual({ outcome: "failed", error });
  });

  it.each([
    { name: "selected twice, once bare and once with the hone prefix", prefixed: "eslint" },
    { name: "both adopted and not adopted, bare and hone-prefixed", prefixed: "not-adopted" },
  ])("refuses a clause $name as duplicate-clause", ({ prefixed }) => {
    const document = {
      version: 1,
      ruleSets: {},
      clauses: { "CD-14#class-syntax": "walker", "hone/CD-14#class-syntax": prefixed },
    };

    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file).toEqual({
      outcome: "failed",
      error: {
        kind: "duplicate-clause",
        address: "CD-14#class-syntax",
        prefixedAddress: "hone/CD-14#class-syntax",
      },
    });
  });

  it.each([
    {
      before: "a clause selected twice",
      name: "hone",
      clauses: { "CD-14#class-syntax": "walker", "hone/CD-14#class-syntax": "walker" },
    },
    {
      before: "the clause addresses that name it",
      name: "hone-web",
      clauses: { "hone-web/CD-14#class-syntax": "walker" },
    },
  ])("refuses the reserved rule-set name $name before $before", ({ name, clauses }) => {
    const document = { version: 1, ruleSets: { [name]: "team-rules" }, clauses };

    const file = createSelectionFile({ document, path: "/repo/disciplines.json" });

    expect(file).toEqual({ outcome: "failed", error: { kind: "reserved-rule-set-name", name } });
  });
});

describe("runSettingsOf", () => {
  it("is the full report and the default assessment when disciplines.json sets neither", () => {
    const file = createSelectionFile({
      document: { version: 1, ruleSets: {}, clauses: {} },
      path: "/repo/disciplines.json",
    });
    assert(file.outcome === "ok");

    const settings = runSettingsOf({ file: file.value });

    expect(settings).toEqual({ reportOutput: "full", assessment: { forfeiture: "this-run" } });
  });

  it.each([
    { reportOutput: "full", assessment: { forfeiture: "this-run" } },
    { reportOutput: "failures-only", assessment: { forfeiture: "elsewhere" } },
    { reportOutput: "counts", assessment: { forfeiture: "this-run" } },
    { reportOutput: "verdict-only", assessment: { forfeiture: "elsewhere" } },
  ])(
    "reads the report output $reportOutput and its assessment from disciplines.json",
    (settings) => {
      const file = createSelectionFile({
        document: { version: 1, ruleSets: {}, clauses: {}, ...settings },
        path: "/repo/disciplines.json",
      });
      assert(file.outcome === "ok");

      const read = runSettingsOf({ file: file.value });

      expect(read).toEqual(settings);
    },
  );

  it("is the default assessment for an empty assessment object", () => {
    const file = createSelectionFile({
      document: { version: 1, ruleSets: {}, clauses: {}, assessment: {} },
      path: "/repo/disciplines.json",
    });
    assert(file.outcome === "ok");

    const settings = runSettingsOf({ file: file.value });

    expect(settings).toEqual({ reportOutput: "full", assessment: { forfeiture: "this-run" } });
  });

  it("reads the run settings without resolving the selected clauses", () => {
    const file = createSelectionFile({
      document: {
        version: 1,
        ruleSets: {},
        clauses: { "CD-99#missing": "walker" },
        reportOutput: "counts",
        assessment: { forfeiture: "elsewhere" },
      },
      path: "/repo/disciplines.json",
    });
    assert(file.outcome === "ok");

    const settings = runSettingsOf({ file: file.value });

    expect(settings).toEqual({ reportOutput: "counts", assessment: { forfeiture: "elsewhere" } });
  });
});

describe("createStatedSettings", () => {
  it.each([
    { given: "nothing", document: {}, stated: [] },
    { given: "version", document: { version: 1 }, stated: ["version"] },
    { given: "ruleSets", document: { ruleSets: {} }, stated: ["ruleSets"] },
    { given: "clauses, as checks", document: { clauses: {} }, stated: ["checks"] },
    { given: "exclude", document: { exclude: [] }, stated: ["exclude"] },
    {
      given: "clauseSettings, as checkSettings",
      document: { clauseSettings: {} },
      stated: ["checkSettings"],
    },
    {
      given: "assessment's forfeiture",
      document: { assessment: { forfeiture: "this-run" } },
      stated: ["forfeiture"],
    },
    { given: "an empty assessment", document: { assessment: {} }, stated: [] },
    { given: "reportOutput", document: { reportOutput: "full" }, stated: ["reportOutput"] },
    { given: "checkEditions", document: { checkEditions: "pinned" }, stated: ["checkEditions"] },
    {
      given: "eslintConfigLookup",
      document: { eslintConfigLookup: "nearest-to-file" },
      stated: ["eslintConfigLookup"],
    },
    {
      given: "eslintConfigRoots",
      document: { eslintConfigRoots: [] },
      stated: ["eslintConfigRoots"],
    },
    {
      given: "a key version 2 has no place for",
      document: { fileExceptionWhyChains: "required" },
      stated: [],
    },
    { given: "a document that is not an object", document: [], stated: [] },
    {
      given: "keys in the team's own order",
      document: {
        checkEditions: "pinned",
        assessment: { forfeiture: "this-run" },
        clauses: {},
        version: 1,
      },
      stated: ["checkEditions", "forfeiture", "checks", "version"],
    },
  ] as const)("names what the file states when it gives $given", ({ document, stated }) => {
    const found = createStatedSettings({ document });

    expect(found).toEqual(stated);
  });
});
