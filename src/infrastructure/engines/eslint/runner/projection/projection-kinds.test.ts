import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import {
  createEslintProjectionFiles,
  listChecksProjectionFileNames,
  listChecksProjectionOutputs,
  mapKindToChecksProjectionOutputs,
} from "./projection-kinds.ts";

describe("createEslintProjectionFiles", () => {
  it("builds hone.eslint.mjs, the checks file and their declarations for the mjs kind", () => {
    const files = createEslintProjectionFiles();

    assert(files.outcome === "ok");
    expect(files.value.checks.mjs).toEqual({
      kind: "mjs",
      configuration: "hone.eslint.mjs",
      declaration: "hone.eslint.d.mts",
      checks: "hone.eslint.checks.mjs",
      checksDeclaration: "hone.eslint.checks.d.mts",
      checksImport: "hone.eslint.checks.mjs",
    });
  });

  it("builds hone.eslint.ts and the checks file for the ts kind, imported as JavaScript", () => {
    const files = createEslintProjectionFiles();

    assert(files.outcome === "ok");
    expect(files.value.checks.ts).toEqual({
      kind: "ts",
      configuration: "hone.eslint.ts",
      checks: "hone.eslint.checks.ts",
      checksImport: "hone.eslint.checks.js",
    });
  });

  it("builds the version 1 projection file", () => {
    const files = createEslintProjectionFiles();

    assert(files.outcome === "ok");
    expect(files.value.versionOne).toBe("disciplines.eslint.mjs");
  });
});

describe("mapKindToChecksProjectionOutputs", () => {
  const handedNames = [
    "config/team.eslint.mjs",
    "config/team.eslint.d.mts",
    "config/team.checks.mjs",
    "config/team.checks.d.mts",
    "config/team.eslint.ts",
  ] as const;

  it("gives the mjs outputs of the files it is handed", () => {
    const paths = everyOk({ entries: handedNames, resolve: createRepoPath });
    const versionOne = createRepoPath("config/version-one.eslint.mjs");
    assert(paths.outcome === "ok");
    assert(versionOne.outcome === "ok");
    const [configuration, declaration, checks, checksDeclaration, tsConfiguration] = paths.value;
    const mjs = {
      kind: "mjs",
      configuration,
      declaration,
      checks,
      checksDeclaration,
      checksImport: "team.checks.mjs",
    } as const;
    const ts = {
      kind: "ts",
      configuration: tsConfiguration,
      checks: tsConfiguration,
      checksImport: "team.checks.js",
    } as const;
    const files = { checks: { mjs, ts }, versionOne: versionOne.value };

    const outputs = mapKindToChecksProjectionOutputs({ kind: "mjs", files });

    expect(outputs).toEqual({
      kind: "mjs",
      configuration: "config/team.eslint.mjs",
      declaration: "config/team.eslint.d.mts",
      checks: "config/team.checks.mjs",
      checksDeclaration: "config/team.checks.d.mts",
      checksImport: "team.checks.mjs",
    });
  });

  it("gives the ts outputs of the files it is handed", () => {
    const paths = everyOk({ entries: handedNames, resolve: createRepoPath });
    const versionOne = createRepoPath("config/version-one.eslint.mjs");
    assert(paths.outcome === "ok");
    assert(versionOne.outcome === "ok");
    const [configuration, declaration, checks, checksDeclaration, tsConfiguration] = paths.value;
    const mjs = {
      kind: "mjs",
      configuration,
      declaration,
      checks,
      checksDeclaration,
      checksImport: "team.checks.mjs",
    } as const;
    const ts = {
      kind: "ts",
      configuration: tsConfiguration,
      checks: tsConfiguration,
      checksImport: "team.checks.js",
    } as const;
    const files = { checks: { mjs, ts }, versionOne: versionOne.value };

    const outputs = mapKindToChecksProjectionOutputs({ kind: "ts", files });

    expect(outputs).toEqual({
      kind: "ts",
      configuration: "config/team.eslint.ts",
      checks: "config/team.eslint.ts",
      checksImport: "team.checks.js",
    });
  });
});

describe("listChecksProjectionOutputs", () => {
  it("lists every file of the mjs outputs it is handed", () => {
    const paths = everyOk({
      entries: ["custom.mjs", "custom.d.mts", "custom.checks.mjs", "custom.checks.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [configuration, declaration, checks, checksDeclaration] = paths.value;
    const outputs = {
      kind: "mjs",
      configuration,
      declaration,
      checks,
      checksDeclaration,
      checksImport: "custom.checks.mjs",
    } as const;

    const files = listChecksProjectionOutputs({ outputs });

    expect(files).toEqual([
      "custom.mjs",
      "custom.d.mts",
      "custom.checks.mjs",
      "custom.checks.d.mts",
    ]);
  });

  it("lists every file of the ts outputs it is handed", () => {
    const paths = everyOk({
      entries: ["custom.eslint.ts", "custom.checks.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [configuration, checks] = paths.value;
    const outputs = {
      kind: "ts",
      configuration,
      checks,
      checksImport: "custom.checks.js",
    } as const;

    const files = listChecksProjectionOutputs({ outputs });

    expect(files).toEqual(["custom.eslint.ts", "custom.checks.ts"]);
  });
});

describe("listChecksProjectionFileNames", () => {
  it("lists the name of every file the mjs kind writes", () => {
    const names = listChecksProjectionFileNames({ kind: "mjs" });

    expect(names).toEqual([
      "hone.eslint.mjs",
      "hone.eslint.d.mts",
      "hone.eslint.checks.mjs",
      "hone.eslint.checks.d.mts",
    ]);
  });

  it("lists the name of every file the ts kind writes", () => {
    const names = listChecksProjectionFileNames({ kind: "ts" });

    expect(names).toEqual(["hone.eslint.ts", "hone.eslint.checks.ts"]);
  });
});
