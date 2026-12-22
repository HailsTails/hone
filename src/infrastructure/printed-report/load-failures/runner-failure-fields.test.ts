import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";

describe("mapRunnerFailureToFields", () => {
  it("gives a piece failure's kind, piece root and detail", () => {
    const failure: RunnerFailure = {
      kind: "piece-invalid",
      pieceRoot: "/repo/pieces/loops",
      detail: "no runner.mjs",
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual(["piece-invalid", "/repo/pieces/loops", "no runner.mjs"]);
  });

  it("names each piece on version 2 walker contract names with its old members, then the count and the migration step", () => {
    const failure: RunnerFailure = {
      kind: "pieces-on-old-names",
      pieces: [
        { pieceRoot: "rules/banned-forms", renamed: [{ old: "prepare", current: "createCheck" }] },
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
      "rules/banned-forms (prepare is createCheck):",
      "rules/decision-record (enter is readNode, finish is readHits):",
      "2 pieces on version 2 walker contract names; rename every member that MIGRATING.md section 21 step 11 lists",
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

  it("gives a tool failure's kind and detail", () => {
    const failure: RunnerFailure = { kind: "tool-failed", detail: "ESLint exited 2" };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual(["tool-failed", "ESLint exited 2"]);
  });

  it("gives a missing optional peer with what was found, the supported range and where to install it", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "eslint",
          peer: "optional",
          supported: "^9.39.5 || ^10.15.0",
          found: { state: "not-installed" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      "eslint found not installed, supported ^9.39.5 || ^10.15.0: add a supported version to the devDependencies of the repository root",
    ]);
  });

  it("gives every unavailable peer with what was found and its range, and asks for a supported version of each", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "@typescript-eslint/parser",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "not-installed" },
        },
        {
          packageName: "@typescript-eslint/eslint-plugin",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "installed", version: "7.18.0" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      "@typescript-eslint/parser found not installed, supported ^8.58.0; @typescript-eslint/eslint-plugin found 7.18.0, supported ^8.58.0: add a supported version of each to the devDependencies of the repository root",
    ]);
  });

  it("points a repository on TypeScript 7 to the layout that runs TypeScript 6 beside it", () => {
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
      "typescript found 7.0.2, supported >=4.8.4 <7.0.0: TypeScript 7 runs beside Hone with TypeScript 6 installed as typescript and TypeScript 7 as @typescript/native, as ADOPTING.md step 2a shows",
    ]);
  });

  it("points to the TypeScript 7 layout when the parser that refused TypeScript 7 is named beside it", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "@typescript-eslint/parser",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "unloadable", detail: "typescript-eslint does not support TS 7.0." },
        },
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
      "@typescript-eslint/parser found unloadable: typescript-eslint does not support TS 7.0., supported ^8.58.0; typescript found 7.0.2, supported >=4.8.4 <7.0.0: TypeScript 7 runs beside Hone with TypeScript 6 installed as typescript and TypeScript 7 as @typescript/native, as ADOPTING.md step 2a shows",
    ]);
  });

  it("gives a missing required peer as an incomplete install of the package and how to repair it", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "typescript",
          peer: "required",
          supported: ">=4.8.4 <7.0.0",
          found: { state: "not-installed" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      "typescript found not installed, supported >=4.8.4 <7.0.0: typescript is a required peer of @hailstails/hone, so this install is incomplete; add a supported version to the devDependencies of the repository root and reinstall",
    ]);
  });

  it("gives a required peer that is installed but out of range the plain repair, not an incomplete install", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "typescript",
          peer: "required",
          supported: ">=4.8.4 <7.0.0",
          found: { state: "installed", version: "4.7.4" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      "typescript found 4.7.4, supported >=4.8.4 <7.0.0: add a supported version to the devDependencies of the repository root",
    ]);
  });

  it("asks for a reinstall, not a supported version, when an installed peer can't be loaded", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "typescript",
          peer: "required",
          supported: ">=4.8.4 <7.0.0",
          found: { state: "unloadable", detail: "Cannot find module './lib/typescript.js'" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      "typescript found unloadable: Cannot find module './lib/typescript.js', supported >=4.8.4 <7.0.0: reinstall the repository's dependencies with its package manager, so the installed copy is whole",
    ]);
  });

  it("asks for one reinstall when several installed peers can't be loaded or located", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "eslint",
          peer: "optional",
          supported: "^9.39.5 || ^10.15.0",
          found: { state: "unloadable", detail: "node:eslint (the text is not a file: URL)" },
        },
        {
          packageName: "@typescript-eslint/parser",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "unloadable", detail: "Unexpected token" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      "eslint found unloadable: node:eslint (the text is not a file: URL), supported ^9.39.5 || ^10.15.0; @typescript-eslint/parser found unloadable: Unexpected token, supported ^8.58.0: reinstall the repository's dependencies with its package manager, so the installed copy is whole",
    ]);
  });

  it("gives both repairs when one peer is missing and another can't be loaded", () => {
    const failure: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [
        {
          packageName: "eslint",
          peer: "optional",
          supported: "^9.39.5 || ^10.15.0",
          found: { state: "not-installed" },
        },
        {
          packageName: "@typescript-eslint/parser",
          peer: "optional",
          supported: "^8.58.0",
          found: { state: "unloadable", detail: "Unexpected token" },
        },
      ],
    };

    const fields = mapRunnerFailureToFields({ failure });

    expect(fields).toStrictEqual([
      "toolchain-unavailable",
      "eslint found not installed, supported ^9.39.5 || ^10.15.0; @typescript-eslint/parser found unloadable: Unexpected token, supported ^8.58.0: add a supported version to the devDependencies of the repository root; reinstall the repository's dependencies with its package manager, so the installed copy is whole",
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
      "resolved from /repo/node_modules/@hailstails/hone/node_modules/typescript/lib/typescript.js inside the core install /repo/node_modules/@hailstails/hone: delete /repo/node_modules/@hailstails/hone/node_modules, then reinstall the package with the repository's package manager, so the repository's own copy is used",
    ]);
  });
});
