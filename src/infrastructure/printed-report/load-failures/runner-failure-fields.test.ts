import { assert, describe, expect, it } from "vitest";

import { DOC_PAGES } from "../../../domain/report/doc-page.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";

describe("mapRunnerFailureToFields", () => {
  it("gives a piece failure's kind, piece root and detail", () => {
    const failure: RunnerFailure = {
      kind: "piece-invalid",
      pieceRoot: "/repo/pieces/loops",
      detail: { kind: "unconverted", text: "no runner.mjs" },
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual(["piece-invalid", "/repo/pieces/loops", "no runner.mjs"]);
  });

  it("names the check, the kind and the setting a piece read without its declaration", () => {
    const failure: RunnerFailure = {
      kind: "setting-undeclared",
      pieceRoot: "/repo/pieces/reach",
      check: "machine-touched-in-a-unit-test#machine-module-or-global",
      settingKind: "pattern-list",
      setting: "machinePackages",
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "setting-undeclared",
      "/repo/pieces/reach",
      "machine-touched-in-a-unit-test#machine-module-or-global declares no pattern-list setting machinePackages",
    ]);
  });

  it("names each piece on the old entry, then the count and the change that loads them", () => {
    const failure: RunnerFailure = {
      kind: "pieces-on-old-entry",
      pieceRoots: ["/repo/pieces/scratch", "/repo/pieces/markers"],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "pieces-on-old-entry",
      "/repo/pieces/scratch:",
      "/repo/pieces/markers:",
      expect.stringMatching(/^2 .*\bcreateCheck\b.*\bcreatePreparedCheck\b.*\breadCheckSetting\b/u),
    ]);
  });

  it("tells a piece reading a list from a setting declared without a kind which kind to declare", () => {
    const failure: RunnerFailure = {
      kind: "setting-kind-undeclared",
      pieceRoot: "/repo/pieces/markers",
      check: "prose-in-code#comment-prose",
      settingKind: "text-list",
      setting: "markers",
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "setting-kind-undeclared",
      "/repo/pieces/markers",
      'prose-in-code#comment-prose reads markers as a text-list: give markers "kind": "text-list" under checkSettings in piece.json',
    ]);
  });

  it("tells a piece reading a setting with no known kind the kinds it may pass", () => {
    const failure: RunnerFailure = {
      kind: "setting-kind-unknown",
      pieceRoot: "/repo/pieces/markers",
      check: "prose-in-code#comment-prose",
      setting: "markers",
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "setting-kind-unknown",
      "/repo/pieces/markers",
      expect.stringMatching(/\bprose-in-code#comment-prose\b.*\bmarkers\b/u),
    ]);
  });

  it("names each piece on version 2 walker contract names with its old members, then the count and the migration step", () => {
    const failure: RunnerFailure = {
      kind: "pieces-on-old-names",
      pieces: [
        {
          pieceRoot: "rules/banned-forms",
          renamed: [{ old: "prepare", current: "createPreparedCheck" }],
        },
        {
          pieceRoot: "rules/decision-record",
          renamed: [
            { old: "enter", current: "readNode" },
            { old: "finish", current: "readHits" },
          ],
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "pieces-on-old-names",
      "rules/banned-forms (prepare is createPreparedCheck):",
      "rules/decision-record (enter is readNode, finish is readHits):",
      expect.stringMatching(/^2 /),
    ]);
    expect(fields).toStrictEqual([
      "pieces-on-old-names",
      "rules/banned-forms (prepare is createPreparedCheck):",
      "rules/decision-record (enter is readNode, finish is readHits):",
      expect.stringContaining(DOC_PAGES.versionThree),
    ]);
  });

  it("gives a file failure's kind, file and detail", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const failure: RunnerFailure = {
      kind: "file-unparseable",
      file: file.value,
      detail: "unexpected token",
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual(["file-unparseable", "src/a.ts", "unexpected token"]);
  });

  it.each([
    { detail: { kind: "parser-text", parser: "node", text: "EACCES" }, pattern: /^EACCES$/u },
    {
      detail: { kind: "not-a-file", path: "/repository/base/tsconfig.json" },
      pattern: /^\/repository\/base\/tsconfig\.json is not a file$/u,
    },
  ] as const)("gives an unreadable file's kind, file and $detail.kind", ({ detail, pattern }) => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const failure: RunnerFailure = { kind: "file-unreadable", file: file.value, detail };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual(["file-unreadable", "src/a.ts", expect.stringMatching(pattern)]);
  });

  it("gives a tool failure's kind and detail", () => {
    const failure: RunnerFailure = {
      kind: "tool-failed",
      detail: { kind: "unconverted", text: "ESLint exited 2" },
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual(["tool-failed", "ESLint exited 2"]);
  });

  it("names each unavailable peer with what was found and its range, no version for a missing one, then two repairs that differ", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "eslint",
          peer: "optional",
          supported: "^9.39.5",
          found: { state: "not-installed" },
        },
        {
          packageName: "@typescript-eslint/eslint-plugin",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "installed", version: "7.18.0" },
        },
        {
          packageName: "@typescript-eslint/parser",
          peer: "optional",
          supported: "^8.59.0",
          found: {
            state: "unloadable",
            cause: { kind: "parser-text", parser: "node", text: "Unexpected token" },
          },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      expect.stringMatching(
        /^eslint [^\d;]+\^9\.39\.5; @typescript-eslint\/eslint-plugin .*7\.18\.0.*\^8\.58\.0; @typescript-eslint\/parser .*Unexpected token.*\^8\.59\.0: (?<first>[^;]+); (?!\k<first>$)[^;]+$/u,
      ),
    ]);
  });

  it.each([
    { cause: { kind: "manifest-invalid" }, pattern: /\boxlint\b[^;]*\bmanifest\b/u },
    {
      cause: { kind: "unconverted", text: "oxlint could not be loaded: gone" },
      pattern: /\boxlint\b[^;]*\bunloadable: oxlint could not be loaded: gone\b/u,
    },
    {
      cause: { kind: "package-unlocatable", url: "node:oxlint", detail: "not a file: URL" },
      pattern: /\boxlint\b[^;]*\bnode:oxlint\b[^;]*\bnot a file: URL\b/u,
    },
  ] as const)(
    "prints a peer left unloadable by $cause.kind with its data",
    ({ cause, pattern }) => {
      const failure: RunnerFailure = {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "oxlint",
            peer: "required",
            supported: "^1.0.0",
            found: { state: "unloadable", cause },
          },
        ],
      };

      const fields = mapRunnerFailureToFields({ failure });

      expect(fields).toStrictEqual(["toolchain-unavailable", expect.stringMatching(pattern)]);
    },
  );

  it("prints the repair it picked, so TypeScript 7 is given the page on running TypeScript 6 beside it", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "typescript",
          peer: "required",
          supported: ">=4.8.4 <7.0.0",
          found: { state: "installed", version: "7.0.2" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      expect.stringContaining(DOC_PAGES.typeScriptSeven),
    ]);
  });

  it("gives a shadowed toolchain package with where it resolved and what to delete before reinstalling", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-shadowed",
      packageName: "typescript",
      location: "/repo/node_modules/@hailstails/hone/node_modules/typescript/lib/typescript.js",
      installRoot: "/repo/node_modules/@hailstails/hone",
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-shadowed",
      "typescript",
      expect.stringMatching(
        /\/repo\/node_modules\/@hailstails\/hone\/node_modules\/typescript\/lib\/typescript\.js.*\/repo\/node_modules\/@hailstails\/hone\b(?!\/).*\/repo\/node_modules\/@hailstails\/hone\/node_modules\b(?!\/)/u,
      ),
    ]);
  });
});
