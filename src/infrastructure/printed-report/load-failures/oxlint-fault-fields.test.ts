import { describe, expect, it } from "vitest";

import type { OxlintFault } from "../../../domain/runner/oxlint-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { OXLINT_FAULT_FIELDS } from "./oxlint-fault-fields.ts";

describe("OXLINT_FAULT_FIELDS", () => {
  it.each<{ readonly fault: OxlintFault; readonly carried: RegExp }>([
    {
      fault: { kind: "oxlint-config-not-tracked", file: "apps/web/.oxlintrc.json" },
      carried: /\bapps\/web\/\.oxlintrc\.json\b/u,
    },
    {
      fault: { kind: "oxlint-configs-share-folder", folder: "apps/web" },
      carried: /\bapps\/web$/u,
    },
    {
      fault: { kind: "oxlint-scope-outside-repository", path: "../web" },
      carried: /\.\.\/web$/u,
    },
    {
      fault: {
        kind: "oxlint-run-failed",
        failure: { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "heap exhausted" },
      },
      carried: /\bSIGKILL\b.*\bheap exhausted\b/su,
    },
    { fault: { kind: "oxlint-silent-exit", status: 37 }, carried: /\b37$/u },
    {
      fault: {
        kind: "oxlint-output-refused",
        output: "diagnostics",
        fields: [
          { kind: "field-refused", path: ["number_of_files"], refusal: { kind: "missing" } },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      },
      carried: /✖ number_of_files\b[^\n]*\n✖ the output\b/u,
    },
    {
      fault: {
        kind: "oxlint-message-unplaced",
        file: "src/a.ts",
        message: { kind: "parser-text", parser: "oxlint", text: "Failed to open file" },
      },
      carried: /^src\/a\.ts: Failed to open file$/u,
    },
    { fault: { kind: "oxlint-finding-unrequested" }, carried: /finding in an unrequested file$/u },
    { fault: { kind: "oxlint-directive-unknown", file: "src/a.ts" }, carried: /^src\/a\.ts:/u },
    {
      fault: { kind: "oxlint-disable-unrequested", files: ["src/b.ts", "src/c.ts"] },
      carried: /\bsrc\/b\.ts\b.*\bsrc\/c\.ts$/u,
    },
    {
      fault: { kind: "oxlint-tsconfigs-unread", detail: "unreadable config" },
      carried: /\bunreadable config$/u,
    },
    {
      fault: { kind: "oxlint-workspace-file-unwritten", path: "/tmp/hone-1/a.ts", detail: "EROFS" },
      carried: /\/tmp\/hone-1\/a\.ts\b.*\bEROFS$/u,
    },
    {
      fault: {
        kind: "oxlint-workspace-folder-uncreated",
        path: "/tmp/hone-1/src",
        detail: "ENOSPC",
      },
      carried: /\/tmp\/hone-1\/src\b.*\bENOSPC$/u,
    },
    {
      fault: {
        kind: "temporary-directory-failed",
        failure: { kind: "unremoved", path: "/tmp/hone-1", detail: "EBUSY" },
      },
      carried: /\/tmp\/hone-1\b.*\bEBUSY$/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({ table: OXLINT_FAULT_FIELDS, wording: { failure: fault } });

    expect(text).toMatch(carried);
  });
});
