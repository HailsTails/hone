import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ToolFault } from "../../../domain/runner/tool-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { TOOL_FAULT_FIELDS } from "./tool-fault-fields.ts";

describe("TOOL_FAULT_FIELDS", () => {
  it.each<{ readonly fault: ToolFault; readonly carried: RegExp }>([
    { fault: { kind: "unconverted", text: "ESLint exited 2" }, carried: /^ESLint exited 2$/u },
    {
      fault: { kind: "parser-text", parser: "typescript", text: "Debug Failure" },
      carried: /^Debug Failure$/u,
    },
    {
      fault: { kind: "piece-unreadable", pieceFile: "/install/piece.json", detail: "EACCES" },
      carried: /\/install\/piece\.json\b.*\bEACCES$/u,
    },
    {
      fault: {
        kind: "piece-unbuilt",
        pieceFile: "/install/piece.json",
        fault: { kind: "plugin-unloadable", path: "/install/plugin.ts", detail: "SyntaxError" },
      },
      carried: /\/install\/piece\.json\b.*\/install\/plugin\.ts\b.*\bSyntaxError$/u,
    },
    {
      fault: { kind: "check-rule-missing", ruleId: "hone/symptom-a#check-b" },
      carried: /\bhone\/symptom-a#check-b\b/u,
    },
    {
      fault: {
        kind: "namespace-plugin-unbuilt",
        namespace: "acme",
        fault: { kind: "plugin-unloadable", path: "/repo/plugin.ts", detail: "ENOENT" },
      },
      carried: /\bacme\b.*\/repo\/plugin\.ts\b.*\bENOENT$/u,
    },
    {
      fault: { kind: "parser-text", parser: "eslint", text: "visitor is not a function" },
      carried: /^visitor is not a function$/u,
    },
    {
      fault: { kind: "parser-text", parser: "oxlint", text: "Failed to parse configuration" },
      carried: /^Failed to parse configuration$/u,
    },
    { fault: { kind: "oxlint-silent-exit", status: 37 }, carried: /\b37$/u },
    {
      fault: { kind: "working-directory-unusable", path: "work/here" },
      carried: /\bwork\/here\b/u,
    },
    {
      fault: {
        kind: "install-root-unresolvable",
        url: "file:///install/runner.js",
        cause: { kind: "entry-unresolved", detail: "not a file URL" },
      },
      carried: /\bfile:\/\/\/install\/runner\.js\b.*\bnot a file URL\b/u,
    },
    { fault: { kind: "eslint-major-unsupported", version: "8.57.0" }, carried: /\b8\.57\.0$/u },
    {
      fault: { kind: "hone-plugin-unimportable", importingDirectory: "/repo/apps/web" },
      carried: /\/repo\/apps\/web$/u,
    },
    {
      fault: { kind: "namespace-plugin-unimportable", importingDirectory: "/repo/apps/web" },
      carried: /\/repo\/apps\/web$/u,
    },
    {
      fault: {
        kind: "reused-rules-unimportable",
        reuses: "unicorn",
        importingDirectory: "/repo/apps/web",
      },
      carried: /\bunicorn\b.*\/repo\/apps\/web$/u,
    },
    {
      fault: {
        kind: "plugin-source-unimportable",
        namespace: "acme",
        source: "/pieces/acme.ts",
        importingDirectory: "/repo/apps/web",
      },
      carried: /\bacme\b.*\/pieces\/acme\.ts\b.*\/repo\/apps\/web$/u,
    },
    {
      fault: {
        kind: "install-manifest-unreadable",
        manifest: "/install/package.json",
        detail: "ENOENT",
      },
      carried: /\/install\/package\.json\b.*\bENOENT$/u,
    },
    {
      fault: {
        kind: "install-manifest-unparseable",
        manifest: "/install/package.json",
        detail: { kind: "parser-text", parser: "json", text: "Unexpected token n" },
      },
      carried: /\/install\/package\.json\b.*\bUnexpected token n$/u,
    },
    {
      fault: { kind: "install-manifest-unnamed", manifest: "/install/package.json" },
      carried: /\/install\/package\.json\b/u,
    },
    {
      fault: { kind: "version-one-plugin-missing", namespace: "hone-cd2" },
      carried: /\bhone-cd2\b/u,
    },
    {
      fault: { kind: "rule-enabled-twice", namespace: "acme", rule: "no-loops" },
      carried: /\bacme\/no-loops$/u,
    },
    { fault: { kind: "rule-without-check", ruleId: "acme/no-any" }, carried: /\bacme\/no-any\b/u },
    {
      fault: { kind: "check-not-on-eslint", address: "loops#counted" },
      carried: /^loops#counted\b/u,
    },
    {
      fault: { kind: "linted-outside-repository", path: "/elsewhere/a.ts" },
      carried: /\/elsewhere\/a\.ts\b/u,
    },
    { fault: { kind: "case-inline-config-unreadable", caseName: "class" }, carried: /\bclass$/u },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({ table: TOOL_FAULT_FIELDS, wording: { failure: fault } });

    expect(text).toMatch(carried);
  });

  it.each([
    { fault: { kind: "projection-unread" }, carried: /\bsrc\/a\.ts\b/u },
    {
      fault: { kind: "projection-unwritten", detail: "EROFS" },
      carried: /\bsrc\/a\.ts\b.*\bEROFS$/u,
    },
    {
      fault: { kind: "projection-unremoved", detail: "EPERM" },
      carried: /\bsrc\/a\.ts\b.*\bEPERM$/u,
    },
    { fault: { kind: "inline-config-unreadable" }, carried: /^src\/a\.ts:/u },
    {
      fault: {
        kind: "package-manifest-unparseable",
        detail: { kind: "parser-text", parser: "json", text: "Unexpected end" },
      },
      carried: /^src\/a\.ts: Unexpected end$/u,
    },
    {
      fault: {
        kind: "package-manifest-refused",
        fields: [
          { kind: "field-refused", path: ["scripts", "lint"], refusal: { kind: "missing" } },
        ],
      },
      carried: /^src\/a\.ts:.*\bscripts\b.*\blint\b/su,
    },
    {
      fault: {
        kind: "suppressions-location-outside-repository",
        script: "lint",
        location: "../b.json",
      },
      carried: /"lint" in src\/a\.ts\b.*\.\.\/b\.json\b/u,
    },
    {
      fault: { kind: "file-outside-program" },
      carried: /^TypeScript left src\/a\.ts out of the program it belongs to$/u,
    },
  ] as const)("gives $fault.kind with its file and the data it carries", ({ fault, carried }) => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const failure: ToolFault = { ...fault, file: file.value };

    const text = mapFailureToText({ table: TOOL_FAULT_FIELDS, wording: { failure } });

    expect(text).toMatch(carried);
  });

  it.each([
    {
      fault: {
        kind: "suppressions-unparseable",
        detail: { kind: "parser-text", parser: "json", text: "Unexpected end" },
      },
      carried: /^ci\/suppressions\.json: Unexpected end$/u,
    },
    {
      fault: {
        kind: "suppressions-refused",
        fields: [
          { kind: "field-refused", path: ["src/a.ts", "count"], refusal: { kind: "missing" } },
        ],
      },
      carried: /^ci\/suppressions\.json:.*\bsrc\/a\.ts\b.*\bcount\b/su,
    },
    {
      fault: { kind: "suppression-outside-repository", key: "../b.ts" },
      carried: /^ci\/suppressions\.json:.*\.\.\/b\.ts\b/u,
    },
  ] as const)(
    "gives $fault.kind with the suppressions file and the data it carries",
    ({ fault, carried }) => {
      const location = createRepoPath("ci/suppressions.json");
      assert(location.outcome === "ok");
      const failure: ToolFault = { ...fault, location: location.value };

      const text = mapFailureToText({ table: TOOL_FAULT_FIELDS, wording: { failure } });

      expect(text).toMatch(carried);
    },
  );
});
