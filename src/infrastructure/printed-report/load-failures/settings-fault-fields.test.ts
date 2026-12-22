import { describe, expect, it } from "vitest";

import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { SettingsFault } from "../../../domain/settings/settings-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { SETTINGS_FAULT_FIELDS } from "./settings-fault-fields.ts";

describe("SETTINGS_FAULT_FIELDS", () => {
  it.each<{ readonly fault: SettingsFault; readonly carried: RegExp }>([
    {
      fault: {
        kind: "field-refused",
        path: ["exclude", 3],
        refusal: { kind: "text-too-short", minimum: 7 },
      },
      carried: /^exclude\.3 .*\b7\b/u,
    },
    {
      fault: { kind: "field-refused", path: [], refusal: { kind: "missing" } },
      carried: /^the settings\b/u,
    },
    {
      fault: { kind: "settings-unknown", settings: ["clauses", "assessment"] },
      carried: /"clauses", "assessment"/u,
    },
    { fault: { kind: "layer-named-twice", layer: "core" }, carried: /^layers: core\b/u },
    {
      fault: { kind: "layer-folder-listed-twice", folder: "src/core" },
      carried: /^layers: src\/core\b/u,
    },
    {
      fault: { kind: "later-layer-reached", layer: "inner", reached: "outer" },
      carried: /^layers: inner\b.*\bouter\b/u,
    },
    {
      fault: { kind: "layer-reached-twice", layer: "outer", reached: "inner" },
      carried: /^layers: outer\b.*\binner\b/u,
    },
    {
      fault: { kind: "context-named-twice", context: "billing" },
      carried: /^contexts: billing\b/u,
    },
    {
      fault: { kind: "context-folder-listed-twice", folder: "src/billing" },
      carried: /^contexts: src\/billing\b/u,
    },
    {
      fault: { kind: "later-context-reached", context: "kernel", reached: "billing" },
      carried: /^contexts: kernel\b.*\bbilling\b/u,
    },
    {
      fault: { kind: "context-reached-twice", context: "billing", reached: "kernel" },
      carried: /^contexts: billing\b.*\bkernel\b/u,
    },
    {
      fault: { kind: "suffix-in-two-roles", suffix: "e2e" },
      carried: /^testFiles\.integrationSuffixes: e2e\b/u,
    },
    { fault: { kind: "folder-in-two-roles", folder: "held" }, carried: /^fixtures: held\b/u },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: SETTINGS_FAULT_FIELDS,
      wording: { failure: fault, whole: "the settings" },
    });

    expect(text).toMatch(carried);
  });

  it("names the command that rewrites the settings of an earlier version", () => {
    const text = mapFailureToText({
      table: SETTINGS_FAULT_FIELDS,
      wording: {
        failure: { kind: "settings-unknown", settings: ["clauses"] },
        whole: "the settings",
      },
    });

    expect(text).toContain(TOOL_IDENTITY.command);
  });
});
