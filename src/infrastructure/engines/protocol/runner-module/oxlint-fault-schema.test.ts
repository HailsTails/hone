import { describe, expect, it } from "vitest";

import { oxlintFaultSchema } from "./oxlint-fault-schema.ts";

describe("oxlintFaultSchema", () => {
  it.each([
    { kind: "oxlint-config-not-tracked", file: ".oxlintrc.json" },
    { kind: "oxlint-configs-share-folder", folder: "apps/web" },
    { kind: "oxlint-scope-outside-repository", path: "../web" },
    {
      kind: "oxlint-run-failed",
      failure: { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "stopped" },
    },
    { kind: "oxlint-silent-exit", status: 3 },
    { kind: "oxlint-output-empty", output: "configuration" },
    {
      kind: "oxlint-output-refused",
      output: "diagnostics",
      fields: [{ kind: "field-refused", path: ["diagnostics"], refusal: { kind: "missing" } }],
    },
    {
      kind: "oxlint-message-unplaced",
      file: "src/a.ts",
      message: { kind: "parser-text", parser: "oxlint", text: "Failed to open file" },
    },
    { kind: "oxlint-directive-unknown", file: "src/a.ts" },
    { kind: "oxlint-disable-unrequested", files: ["src/b.ts", "src/c.ts"] },
    { kind: "oxlint-request-unmeasured" },
    { kind: "oxlint-listed-files-unlinted" },
    { kind: "oxlint-selected-rules-unmeasured" },
    {
      kind: "oxlint-workspace-file-unwritten",
      path: "/tmp/hone-1/a.ts",
      detail: { kind: "parser-text", parser: "node", text: "EROFS" },
    },
    {
      kind: "oxlint-workspace-folder-uncreated",
      path: "/tmp/hone-1/src",
      detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
    },
    {
      kind: "temporary-directory-failed",
      failure: {
        kind: "unremoved",
        path: "/tmp/hone-1",
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
    },
  ])("reads an Oxlint fault of $kind back with its data", (fault) => {
    const parsed = oxlintFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses an output Oxlint isn't asked for", () => {
    const fault = { kind: "oxlint-output-empty", output: "timings" };

    const parsed = oxlintFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });

  it("refuses another parser's words as Oxlint's message", () => {
    const fault = {
      kind: "oxlint-message-unplaced",
      file: "src/a.ts",
      message: { kind: "parser-text", parser: "eslint", text: "Parsing error" },
    };

    const parsed = oxlintFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
