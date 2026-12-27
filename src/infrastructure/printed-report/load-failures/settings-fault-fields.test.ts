import { describe, expect, it } from "vitest";

import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { SETTINGS_FAULT_FIELDS } from "./settings-fault-fields.ts";

describe("SETTINGS_FAULT_FIELDS", () => {
  it.each([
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
      fault: { kind: "casing-folder-listed-twice", folder: "apps/web" },
      carried: /^casing: apps\/web\b/u,
    },
    {
      fault: { kind: "casing-unchosen", folders: ["apps/web", "server"] },
      carried: /^casing: apps\/web, server\b/u,
    },
    {
      fault: { kind: "test-files-folder-listed-twice", folder: "apps/web" },
      carried: /^testFiles: apps\/web\b/u,
    },
    {
      fault: { kind: "vendored-folder-listed-twice", folder: "vendor/sdk" },
      carried: /^vendored: vendor\/sdk\b/u,
    },
    {
      fault: { kind: "suffix-in-two-roles", suffix: "e2e" },
      carried: /^testFiles\.integrationSuffixes: e2e\b/u,
    },
    {
      fault: { kind: "fixtures-folder-listed-twice", folder: "apps/web" },
      carried: /^fixtures: apps\/web\b/u,
    },
    { fault: { kind: "folder-in-two-roles", folder: "held" }, carried: /^fixtures: held\b/u },
  ] as const)("gives $fault.kind with the data it carries", ({ fault, carried }) => {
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
