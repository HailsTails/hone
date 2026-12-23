import { describe, expect, it } from "vitest";

import { toolFaultSchema } from "./tool-fault-schema.ts";

describe("toolFaultSchema", () => {
  it.each([
    { kind: "unconverted", text: "ESLint exited 2" },
    {
      kind: "piece-unreadable",
      pieceFile: "/install/piece.json",
      detail: { kind: "parser-text", parser: "node", text: "EACCES" },
    },
    {
      kind: "piece-unbuilt",
      pieceFile: "/install/piece.json",
      fault: { kind: "piece-rule-missing", rule: "no-loops" },
    },
    { kind: "check-rule-missing", ruleId: "hone/symptom-a#check-b" },
    {
      kind: "namespace-plugin-unbuilt",
      namespace: "acme",
      fault: { kind: "plugin-unloadable", path: "/repo/plugin.ts", detail: "SyntaxError" },
    },
    { kind: "parser-text", parser: "eslint", text: "visitor is not a function" },
    { kind: "parser-text", parser: "oxlint", text: "Failed to parse configuration" },
    { kind: "oxlint-silent-exit", status: 3 },
    { kind: "working-directory-unusable", path: "work" },
    {
      kind: "install-root-unresolvable",
      url: "file:///install/runner.js",
      cause: { kind: "root-not-absolute", foldersAbove: 3 },
    },
    { kind: "eslint-major-unsupported", version: "8.57.0" },
    { kind: "hone-plugin-unimportable", importingDirectory: "/repo/apps/web" },
    { kind: "namespace-plugin-unimportable", importingDirectory: "/repo/apps/web" },
    { kind: "reused-rules-unimportable", reuses: "unicorn", importingDirectory: "/repo/apps/web" },
    {
      kind: "plugin-source-unimportable",
      namespace: "acme",
      source: "/pieces/acme.ts",
      importingDirectory: "/repo/apps/web",
    },
    {
      kind: "install-manifest-unreadable",
      manifest: "/install/package.json",
      detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
    },
    {
      kind: "install-manifest-unparseable",
      manifest: "/install/package.json",
      detail: { kind: "parser-text", parser: "json", text: "Unexpected token n" },
    },
    { kind: "install-manifest-unnamed", manifest: "/install/package.json" },
    { kind: "version-one-plugin-missing", namespace: "hone-cd2" },
    { kind: "rule-enabled-twice", namespace: "acme", rule: "no-loops" },
    { kind: "rule-without-check", ruleId: "acme/no-any" },
    { kind: "check-not-on-eslint", address: "loops#counted" },
    { kind: "linted-outside-repository", path: "/elsewhere/a.ts" },
    { kind: "case-inline-config-unreadable", caseName: "class" },
    {
      kind: "package-manifest-unparseable",
      detail: { kind: "parser-text", parser: "json", text: "Unexpected end" },
      file: "package.json",
    },
    {
      kind: "package-manifest-refused",
      fields: [{ kind: "field-refused", path: ["scripts", "lint"], refusal: { kind: "missing" } }],
      file: "package.json",
    },
    {
      kind: "suppressions-location-outside-repository",
      file: "package.json",
      location: "../b.json",
      script: "lint",
    },
    { kind: "projection-unread", file: "src/a.ts" },
    {
      kind: "projection-unwritten",
      detail: { kind: "parser-text", parser: "node", text: "EROFS" },
      file: "src/a.ts",
    },
    {
      kind: "projection-unremoved",
      detail: { kind: "parser-text", parser: "node", text: "EPERM" },
      file: "src/a.ts",
    },
    { kind: "inline-config-unreadable", file: "src/a.ts" },
    {
      kind: "suppressions-unparseable",
      detail: { kind: "parser-text", parser: "json", text: "Unexpected end" },
      location: "ci/suppressions.json",
    },
    {
      kind: "suppressions-refused",
      fields: [
        { kind: "field-refused", path: ["src/a.ts", "count"], refusal: { kind: "missing" } },
      ],
      location: "ci/suppressions.json",
    },
    { kind: "suppression-outside-repository", key: "../b.ts", location: "ci/suppressions.json" },
  ])("reads a tool fault of $kind back with its data", (fault) => {
    const parsed = toolFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses a file outside the repository", () => {
    const fault = { kind: "projection-unread", file: "../a.ts" };

    const parsed = toolFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });

  it("refuses a piece fault that isn't one", () => {
    const fault = {
      kind: "piece-unbuilt",
      pieceFile: "/install/piece.json",
      fault: { kind: "piece-rule-missing" },
    };

    const parsed = toolFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
