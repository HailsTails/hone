import { describe, expect, it } from "vitest";

import { RECORD_KIND_NAMES } from "../../../../domain/language-layer/authored-item-types.ts";
import { CATALOGUE_LISTINGS } from "../../../../domain/language-layer/catalogue-fault.ts";
import type { ExceptionsFileFault } from "../../../../domain/records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/rule-set-facts.ts";
import type { SettingsFault } from "../../../../domain/settings/settings-fault.ts";
import { malformedDetailSchema } from "./malformed-detail-schema.ts";

describe("malformedDetailSchema", () => {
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
    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it("reads a pattern refusal back with the regular-expression parser's words", () => {
    const detail = {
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
    };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it("refuses a pattern refusal whose words name no parser", () => {
    const detail = {
      kind: "check-setting-refused",
      check: "loop-keyword#loops",
      refusal: {
        kind: "not-a-pattern",
        setting: "trackerPatterns",
        entry: "(",
        engine: { kind: "unconverted", text: "unterminated group" },
      },
    };

    const parsed = malformedDetailSchema.safeParse(detail);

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
    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it("refuses choices on a setting that holds one value", () => {
    const detail = {
      kind: "setting-declaration-refused",
      check: "banned-forms",
      refusal: { kind: "choices-on-a-list", setting: "mode", settingKind: "value" },
    };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed.success).toBe(false);
  });

  it("refuses a malformed file's detail that says where no words came from", () => {
    const detail = "not JSON";

    const parsed = malformedDetailSchema.safeParse(detail);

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
    const detail = { kind: "catalogue", faults: [fault] };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it.each([
    { kind: "field-refused", path: ["rules"], refusal: { kind: "missing" } },
    { kind: "case-misnamed", name: "two-ports", title: "Uses 2 ports", titled: "uses-2-ports" },
    { kind: "point-unowed", symptom: "late-guard", case: "checks-first", point: "fail-fast" },
    { kind: "clause-key-malformed", clause: "console-calls" },
    { kind: "check-named-twice", check: "loop-keyword#loops" },
  ])("reads the version 2 names' fault $kind back with its data", (fault) => {
    const detail = { kind: "version-two-names", faults: [fault] };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it.each(CATALOGUE_LISTINGS)(
    "reads back a name %s lists twice, and one it does not hold",
    (listing) => {
      const detail = {
        kind: "catalogue",
        faults: [
          { kind: "name-listed-twice", listing, name: "guard-first" },
          { kind: "name-unheld", listing, name: "fail-fast" },
        ],
      };

      const parsed = malformedDetailSchema.safeParse(detail);

      expect(parsed).toEqual({ success: true, data: detail });
    },
  );

  it.each(RECORD_KIND_NAMES)("reads back a catalogue missing the record kind %s", (recordKind) => {
    const detail = { kind: "catalogue", faults: [{ kind: "record-kind-missing", recordKind }] };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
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
    const detail = { kind: "version-one-names", faults: [fault] };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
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
    const detail = { kind: "item", fault };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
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
    const detail = { kind: "settings-file", faults: [fault] };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it("reads the faults of the version 1 settings back whole", () => {
    const detail = {
      kind: "version-one-settings",
      faults: [
        { kind: "field-refused", path: ["clauses"], refusal: { kind: "missing" } },
        { kind: "assessment-unknown", concern: "lint", taken: ["forfeiture"] },
      ],
    };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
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
    const detail = { kind: "exceptions-file", faults: [fault] };

    const parsed = malformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });
});
