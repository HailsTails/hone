import { describe, expect, it } from "vitest";

import { PEER_KINDS } from "../../../../domain/runner/runner-failure-types.ts";
import { runnerFailureSchema, runnerFailuresSchema } from "./runner-failure-schema.ts";

describe("runnerFailureSchema", () => {
  it.each([
    {
      kind: "piece-invalid",
      pieceRoot: "mechanisms/audit/CD-14",
      detail: { kind: "unconverted", text: "no check export" },
    },
    { kind: "tool-failed", detail: { kind: "unconverted", text: "eslint exited 2" } },
    {
      kind: "file-unreadable",
      file: "src/a.ts",
      detail: { kind: "parser-text", parser: "node", text: "EACCES" },
    },
    {
      kind: "plugin-conflict",
      detail: { kind: "parser-text", parser: "eslint", text: "two plugins named team" },
    },
    {
      kind: "team-config-unloadable",
      detail: { kind: "parser-text", parser: "eslint", text: "eslint.config.js threw" },
    },
    {
      kind: "runner-invalid-output",
      detail: { kind: "case-without-one-verdict", check: "loops#counted", caseName: "class" },
    },
    { kind: "file-unparseable", file: "src/a.ts", detail: "unexpected token" },
    {
      kind: "setting-undeclared",
      pieceRoot: "rules/banned-forms",
      check: "banned-forms#banned-import",
      settingKind: "text-list",
      setting: "packages",
    },
    {
      kind: "setting-kind-undeclared",
      pieceRoot: "rules/banned-forms",
      check: "banned-forms#banned-import",
      settingKind: "pattern-list",
      setting: "packages",
    },
    {
      kind: "setting-kind-unknown",
      pieceRoot: "rules/banned-forms",
      check: "banned-forms#banned-import",
      setting: "packages",
    },
    { kind: "pieces-on-old-entry", pieceRoots: ["rules/banned-forms", "rules/scratch"] },
  ])("accepts a $kind failure", (failure) => {
    const parsed = runnerFailureSchema.safeParse(failure);

    expect(parsed).toEqual({
      success: true,
      data: failure,
    });
  });

  it.each(PEER_KINDS)("accepts a toolchain-unavailable failure naming a %s peer", (peer) => {
    const failure = {
      kind: "toolchain-unavailable",
      peers: [
        { packageName: "eslint", peer, supported: "^9.0.0", found: { state: "not-installed" } },
      ],
    };

    const parsed = runnerFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it.each([
    { found: { state: "not-installed" } },
    { found: { state: "installed", version: "8.57.1" } },
    {
      found: {
        state: "unloadable",
        cause: { kind: "parser-text", parser: "node", text: "Unexpected end of JSON input" },
      },
    },
    {
      found: {
        state: "unloadable",
        cause: { kind: "unconverted", text: "eslint could not be loaded: gone" },
      },
    },
  ])("accepts a toolchain-unavailable failure whose peer is $found.state", ({ found }) => {
    const failure = {
      kind: "toolchain-unavailable",
      peers: [{ packageName: "eslint", peer: "optional", supported: "^9.0.0", found }],
    };

    const parsed = runnerFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses an unknown failure kind", () => {
    const parsed = runnerFailureSchema.safeParse({ kind: "disk-full", detail: "no space" });

    expect(parsed.success).toBe(false);
  });

  it("refuses a setting failure whose check is not a symptom and check address", () => {
    const parsed = runnerFailureSchema.safeParse({
      kind: "setting-kind-unknown",
      pieceRoot: "rules/banned-forms",
      check: "banned-forms",
      setting: "packages",
    });

    expect(parsed.success).toBe(false);
  });

  it("refuses a failure with no detail", () => {
    const parsed = runnerFailureSchema.safeParse({ kind: "tool-failed" });

    expect(parsed.success).toBe(false);
  });

  it("refuses a piece-invalid failure with no piece root", () => {
    const parsed = runnerFailureSchema.safeParse({
      kind: "piece-invalid",
      detail: { kind: "unconverted", text: "no check export" },
    });

    expect(parsed.success).toBe(false);
  });

  it("refuses a file-unreadable failure whose file is not a repository path", () => {
    const parsed = runnerFailureSchema.safeParse({
      kind: "file-unreadable",
      file: "/etc/passwd",
      detail: { kind: "parser-text", parser: "node", text: "EACCES" },
    });

    expect(parsed.success).toBe(false);
  });

  it("refuses a file-unparseable failure with no file", () => {
    const parsed = runnerFailureSchema.safeParse({
      kind: "file-unparseable",
      detail: "unexpected token",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("runnerFailuresSchema", () => {
  it.each([
    {
      name: "one failure",
      failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } }],
    },
    {
      name: "several failures",
      failures: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } },
        {
          kind: "plugin-conflict",
          detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
        },
      ],
    },
  ] as const)("carries $name across the wire", ({ failures }) => {
    const parsed = runnerFailuresSchema.safeParse(failures);

    expect(parsed).toEqual({ success: true, data: failures });
  });

  it("refuses an empty list", () => {
    const parsed = runnerFailuresSchema.safeParse([]);

    expect(parsed.success).toBe(false);
  });
});
