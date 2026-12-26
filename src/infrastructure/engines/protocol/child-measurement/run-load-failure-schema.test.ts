import { describe, expect, it } from "vitest";

import { RECORD_KIND_NAMES } from "../../../../domain/language-layer/authored-item-types.ts";
import { CATALOGUE_LISTINGS } from "../../../../domain/language-layer/catalogue-fault.ts";
import type { ExceptionsFileFault } from "../../../../domain/records/discipline-exceptions/exceptions-file-fault.ts";
import { OUTDATED_FORMS } from "../../../../domain/report/run-load-failure.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import type { SettingsFault } from "../../../../domain/settings/settings-fault.ts";
import { runLoadFailureSchema } from "./run-load-failure-schema.ts";

describe("runLoadFailureSchema, a no-new-findings run that lacks a landing commit", () => {
  it("reads it back from the settings context", () => {
    const failure = { context: "settings", failure: { kind: "landing-revision-required" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses it from the shared context", () => {
    const failure = { context: "shared", failure: { kind: "landing-revision-required" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});

describe("runLoadFailureSchema, a failure no context owns yet", () => {
  it("reads a load failure back with its kind", () => {
    const failure = { context: "shared", failure: { kind: "config-absent", repo: "/repo" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads invalid arguments back with the problem they hold", () => {
    const failure = {
      context: "shared",
      failure: { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a refused measurement tree back whole", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "measurement-tree-refused",
        fields: [{ kind: "field-refused", path: ["tracked"], refusal: { kind: "missing" } }],
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    { kind: "root-not-absolute", foldersAbove: 2 },
    { kind: "entry-unresolved", detail: "the text is not a file: URL" },
  ])("reads an unresolvable install root's $kind cause back whole", (cause) => {
    const failure = {
      context: "shared",
      failure: { kind: "install-root-unresolvable", url: "file:///hone/src/hone.ts", cause },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    { kind: "parser-text", parser: "json", text: "Unexpected token }" },
    { kind: "unconverted", text: "form a names unregistered check b#c" },
    { kind: "checks-unrun", checks: ["rebinding#test-body", "loop-keyword#loops"] },
    { kind: "form-check-unregistered", form: "a-let", check: "rebinding#test-body" },
    {
      kind: "piece-declaration-refused",
      check: "ambient-randomness#direct-call",
      fields: [
        {
          kind: "field-refused",
          path: ["checkSettings", "edition"],
          refusal: { kind: "setting-reserved-for-editions" },
        },
      ],
    },
    { kind: "team-module-shared" },
    {
      kind: "examples-shared-without-form",
      check: "rebinding#test-body",
      owner: "branch-in-a-test#test-body",
    },
    {
      kind: "check-examples",
      faults: [{ kind: "shared-example-without-check", example: "a-branch" }],
    },
    {
      kind: "fields-refused",
      fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
    },
  ])("reads a malformed file's $kind back whole", (detail) => {
    const failure = {
      context: "shared",
      failure: { kind: "file-malformed", path: "/repo/hone.config.json", detail },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    {
      kind: "git-failed",
      command: "git ls-files",
      fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
    },
    { kind: "pushed-refs-unreadable" },
    { kind: "pushed-ref-not-checked-out", ref: "refs/heads/topic" },
    { kind: "tracked-file-skipped", file: "src/hidden.ts" },
    { kind: "tracked-file-assumed-unchanged", file: "src/hidden.ts" },
    { kind: "tracked-files-changed" },
    { kind: "tracked-name-unheld", name: "src/z\uDCFF.ts" },
  ])("reads a git failure's $kind back whole", (detail) => {
    const failure = { context: "shared", failure: { kind: "git-failed", detail } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a pattern refusal back with the regular-expression parser's words", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/hone.config.json",
        detail: {
          kind: "check-setting-refused",
          check: "loop-keyword#loops",
          refusal: {
            kind: "not-a-pattern",
            setting: "trackerPatterns",
            entry: "(",
            engine: {
              kind: "parser-text",
              parser: "regular-expression",
              text: "unterminated group",
            },
          },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a pattern refusal whose words name no parser", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/hone.config.json",
        detail: {
          kind: "check-setting-refused",
          check: "loop-keyword#loops",
          refusal: {
            kind: "not-a-pattern",
            setting: "trackerPatterns",
            entry: "(",
            engine: { kind: "unconverted", text: "unterminated group" },
          },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });

  it.each([
    {
      kind: "check-setting-refused",
      check: "loop-keyword#loops",
      refusal: { kind: "not-a-text-list", setting: "names" },
    },
    {
      kind: "setting-declaration-refused",
      check: "banned-forms",
      refusal: {
        kind: "kind-disagrees",
        setting: "names",
        declared: "pattern-list",
        implementation: "text-list",
      },
    },
    {
      kind: "setting-declaration-refused",
      check: "banned-forms",
      refusal: { kind: "choices-on-a-list", setting: "names", settingKind: "text-list" },
    },
    {
      kind: "setting-declaration-refused",
      check: "banned-forms",
      refusal: { kind: "default-refused", refusal: { kind: "not-a-text-list", setting: "names" } },
    },
  ])("reads a setting refusal $refusal.kind back whole", (detail) => {
    const failure = {
      context: "shared",
      failure: { kind: "file-malformed", path: "/repo/rules/banned-forms/piece.json", detail },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses choices on a setting that holds one value", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/rules/banned-forms/piece.json",
        detail: {
          kind: "setting-declaration-refused",
          check: "banned-forms",
          refusal: { kind: "choices-on-a-list", setting: "mode", settingKind: "value" },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });

  it("refuses a malformed file's detail that says where no words came from", () => {
    const failure = {
      context: "shared",
      failure: { kind: "file-malformed", path: "/repo/hone.config.json", detail: "not JSON" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });

  it.each([
    {
      kind: "clause-listed-twice",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "clause-checked-twice",
      symptom: "rebinding",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "form-listed-twice",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      form: "a-let",
    },
    { kind: "form-declared-twice", form: "a-let" },
    { kind: "fix-declared-twice", fix: "Keep the values fixed." },
    { kind: "form-without-a-fix", check: "loop-keyword#loops", form: "a-let" },
    { kind: "fix-for-an-undeclared-form", check: "loop-keyword#loops", form: "a-let" },
    { kind: "example-listed-twice", recipe: "guard-clauses", example: "an-else" },
    { kind: "case-indicated-twice", symptom: "rebinding", case: "keeps-state" },
    {
      kind: "situation-indicated-twice",
      symptom: "rebinding",
      case: "keeps-state",
      situation: "in a test",
    },
    { kind: "case-misnamed", name: "two-ports", title: "Uses 2 ports", titled: "uses-2-ports" },
    { kind: "point-unowed", symptom: "late-guard", case: "checks-first", point: "fail-fast" },
    { kind: "divergent-bindings", symptom: "rebinding" },
    { kind: "binding-not-reported", symptom: "rebinding", specific: "outside-party" },
    {
      kind: "check-unheld",
      recipe: "guard-clauses",
      example: "an-else",
      check: "loop-keyword#loops",
    },
    {
      kind: "example-not-indicated",
      recipe: "guard-clauses",
      example: "an-else",
      check: "loop-keyword#loops",
      symptom: "rebinding",
      serves: ["fail-fast"],
    },
    {
      kind: "recipe-not-indicated",
      symptom: "rebinding",
      recipe: "guard-clauses",
      serves: ["fail-fast"],
    },
    {
      kind: "clause-unheld",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "check-out-of-sight",
      check: "loop-keyword#loops",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      symptom: "rebinding",
    },
    {
      kind: "sighting-unchecked",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      symptom: "rebinding",
    },
  ])("reads the catalogue fault $kind back with its data", (fault) => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/rules",
        detail: { kind: "catalogue", faults: [fault] },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    { kind: "field-refused", path: ["rules"], refusal: { kind: "missing" } },
    { kind: "case-misnamed", name: "two-ports", title: "Uses 2 ports", titled: "uses-2-ports" },
    { kind: "point-unowed", symptom: "late-guard", case: "checks-first", point: "fail-fast" },
    { kind: "clause-key-malformed", clause: "console-calls" },
    { kind: "check-named-twice", check: "loop-keyword#loops" },
  ])("reads the version 2 names' fault $kind back with its data", (fault) => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/acme/version-two-names.json",
        detail: { kind: "version-two-names", faults: [fault] },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each(CATALOGUE_LISTINGS)(
    "reads back a name %s lists twice, and one it does not hold",
    (listing) => {
      const failure = {
        context: "shared",
        failure: {
          kind: "file-malformed",
          path: "/repo/rules",
          detail: {
            kind: "catalogue",
            faults: [
              { kind: "name-listed-twice", listing, name: "guard-first" },
              { kind: "name-unheld", listing, name: "fail-fast" },
            ],
          },
        },
      };

      const parsed = runLoadFailureSchema.safeParse(failure);

      expect(parsed).toEqual({ success: true, data: failure });
    },
  );

  it.each(RECORD_KIND_NAMES)("reads back a catalogue missing the record kind %s", (recordKind) => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/rules",
        detail: { kind: "catalogue", faults: [{ kind: "record-kind-missing", recordKind }] },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    { kind: "clause-address-malformed", clause: "CD-1 first" },
    {
      kind: "check-address-malformed",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      check: "loops",
    },
    { kind: "check-named-twice", check: "loop-keyword#loops" },
    {
      kind: "clause-listed-twice",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "check-without-anchor",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "anchor-without-check",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "clause-of-another-rule-set",
      clause: { ruleSet: { name: "acme" }, discipline: "CD-1", clause: "first" },
    },
  ])("reads the version 1 names' fault $kind back with its data", (fault) => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/rules/version-one-names.json",
        detail: { kind: "version-one-names", faults: [fault] },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    { kind: "title-missing" },
    { kind: "fence-unclosed" },
    { kind: "facts-block-missing" },
    { kind: "text-above-facts" },
    { kind: "outside-item-folders" },
    { kind: "item-name-malformed", name: "Bad Name" },
    { kind: "record-kind-unknown", name: "lien" },
    { kind: "symptom-folder-malformed", folder: "Bad Symptom" },
    { kind: "recipe-folder-malformed", folder: "Bad Recipe" },
    { kind: "page-missing", page: "does-one-job.md" },
    { kind: "facts-file-missing", facts: "does-one-job.json" },
    { kind: "facts-in-both-files", facts: "does-one-job.json" },
    {
      kind: "facts-refused",
      fields: [
        {
          kind: "field-refused",
          path: ["answers", 0, "check"],
          refusal: { kind: "text-misformed", form: "check-address" },
        },
      ],
    },
    { kind: "check-unheld", check: "loop-keyword#loops" },
    { kind: "recipe-unheld", recipe: "guard-clauses", example: "an-else" },
    { kind: "example-held-twice", example: "an-else" },
    { kind: "example-page-differs", example: "an-else", page: "guard-clauses/an-else.md" },
    { kind: "example-heading-differs", example: "an-else", heading: "An else (edited)" },
  ])("reads the item fault $kind back with its data", (fault) => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/rules/typescript/recipes/guard-clauses.md",
        detail: { kind: "item", fault },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each<SettingsFault>([
    { kind: "field-refused", path: ["checks"], refusal: { kind: "missing" } },
    { kind: "settings-unknown", settings: ["clauses", "assessment"] },
    { kind: "layer-named-twice", layer: "core" },
    { kind: "layer-folder-listed-twice", folder: "src/core" },
    { kind: "later-layer-reached", layer: "domain", reached: "adapters" },
    { kind: "layer-reached-twice", layer: "adapters", reached: "domain" },
    { kind: "suffix-in-two-roles", suffix: "it" },
    { kind: "folder-in-two-roles", folder: "__tests__" },
  ])("reads the settings file fault $kind back whole", (fault) => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/hone.config.json",
        detail: { kind: "settings-file", faults: [fault] },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads the faults of the version 1 settings back whole", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/disciplines.json",
        detail: {
          kind: "version-one-settings",
          faults: [
            { kind: "field-refused", path: ["clauses"], refusal: { kind: "missing" } },
            { kind: "assessment-unknown", concern: "lint", taken: ["forfeiture"] },
          ],
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each<ExceptionsFileFault>([
    { kind: "field-refused", path: ["exceptions", 0, "clause"], refusal: { kind: "missing" } },
    {
      kind: "record-misplaced",
      index: 2,
      record: "clause-wide-carve-out",
      clause: "CD-19#boundaries",
      belongsIn: "held/clause-wide-carve-outs/cd-19.json",
    },
    {
      kind: "outside-record-folders",
      exceptionsFolder: "config/held",
      recordFolders: ["file-carve-outs"],
      extension: ".json",
    },
  ])("reads the version 1 records file fault $kind back whole", (fault) => {
    const failure = {
      context: "shared",
      failure: {
        kind: "file-malformed",
        path: "/repo/held.json",
        detail: { kind: "exceptions-file", faults: [fault] },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an unreadable catalogue back with the failure of the file behind it", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "catalogue-not-read",
        path: "/install/rules/typescript",
        reason: {
          reason: "unreadable",
          failure: {
            kind: "file-malformed",
            path: "/install/rules/version-one-names.json",
            detail: {
              kind: "version-one-names",
              faults: [{ kind: "check-named-twice", check: "loop-keyword#loops" }],
            },
          },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a stale projection back with the project command and the file", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "projection",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: "hone.eslint.ts",
        },
        projectCommand: "hone project --repo /repo",
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a stale projection failure for an obsolete output", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "file",
          engine: { name: "eslint" },
          state: "left-over",
          file: "hone.eslint.ts",
        },
        projectCommand: "hone project --repo /repo",
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an out-of-date package projection with its recovery command", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "slice",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: "packages/web/hone.eslint.ts",
        },
        projectCommand: "hone project --repo /repo",
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a check missing from its engine back with its address and mechanism", () => {
    const failure = {
      context: "shared",
      failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a symptom no catalogue holds back with its address", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an item whose facts sit in its page back with its path", () => {
    const failure = {
      context: "shared",
      failure: { kind: "item-facts-in-page", path: "/repo/rules/typescript/symptoms/a.md" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each(OUTDATED_FORMS)("reads an upgrade needed for the %s back with its path", (outdated) => {
    const failure = {
      context: "shared",
      failure: { kind: "upgrade-needed", path: "/repo/hone.config.json", outdated },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a kind no shared failure has", () => {
    const failure = { context: "shared", failure: { kind: "engine-exploded" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});

describe("runLoadFailureSchema, a failure a context owns", () => {
  it("reads an engine's failure back under the engines", () => {
    const failure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "team-config-unloadable",
            detail: { kind: "parser-text", parser: "eslint", text: "eslint.config.mjs threw" },
          },
        ],
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an invalid rule set back with its fault under the rule sets", () => {
    const failure = {
      context: "rule-sets",
      failure: {
        kind: "rule-set-invalid",
        path: "/repo/acme/names.json",
        fault: { kind: "name-without-clause", name: "AC-9#gone", ruleSet: "acme" },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a rule set's failure under the shared context", () => {
    const failure = {
      context: "shared",
      failure: { kind: "unknown-rule-set", name: "acme" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });

  it("reads a catalogue unreadable because its rule set needs an upgrade back under the shared context", () => {
    const failure = {
      context: "shared",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript",
        reason: {
          reason: "unreadable",
          failure: { kind: "rule-set-not-upgraded", path: "node_modules/@hailstails/hone" },
        },
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a check choice back under the settings", () => {
    const failure = {
      context: "settings",
      failure: { kind: "unknown-check", address: "claimed-type#casts" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads refused records back under the records", () => {
    const failure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: "hone-records/debt/claimed-type.json",
            fields: [
              { kind: "field-refused", path: ["records", 0, "file"], refusal: { kind: "missing" } },
            ],
          },
        ],
      },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads a refused base back under the change", () => {
    const failure = {
      context: "change",
      failure: { kind: "default-branch-unreadable", remote: "origin" },
    };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a context no run load failure has", () => {
    const failure = { context: "weather", failure: { kind: "config-absent", repo: "/repo" } };

    const parsed = runLoadFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});
