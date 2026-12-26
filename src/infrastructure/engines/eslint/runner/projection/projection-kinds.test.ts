import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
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
});

describe("mapKindToChecksProjectionOutputs", () => {
  it("gives the mjs outputs of the files it is handed", () => {
    const configuration = createRepoPath("config/team.eslint.mjs");
    assert(configuration.outcome === "ok");
    const declaration = createRepoPath("config/team.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const checks = createRepoPath("config/team.checks.mjs");
    assert(checks.outcome === "ok");
    const checksDeclaration = createRepoPath("config/team.checks.d.mts");
    assert(checksDeclaration.outcome === "ok");
    const tsConfiguration = createRepoPath("config/team.eslint.ts");
    assert(tsConfiguration.outcome === "ok");
    const mjs = {
      kind: "mjs",
      configuration: configuration.value,
      declaration: declaration.value,
      checks: checks.value,
      checksDeclaration: checksDeclaration.value,
      checksImport: "team.checks.mjs",
    } as const;
    const ts = {
      kind: "ts",
      configuration: tsConfiguration.value,
      checks: tsConfiguration.value,
      checksImport: "team.checks.js",
    } as const;
    const files = { checks: { mjs, ts } };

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
    const configuration = createRepoPath("config/team.eslint.mjs");
    assert(configuration.outcome === "ok");
    const declaration = createRepoPath("config/team.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const checks = createRepoPath("config/team.checks.mjs");
    assert(checks.outcome === "ok");
    const checksDeclaration = createRepoPath("config/team.checks.d.mts");
    assert(checksDeclaration.outcome === "ok");
    const tsConfiguration = createRepoPath("config/team.eslint.ts");
    assert(tsConfiguration.outcome === "ok");
    const mjs = {
      kind: "mjs",
      configuration: configuration.value,
      declaration: declaration.value,
      checks: checks.value,
      checksDeclaration: checksDeclaration.value,
      checksImport: "team.checks.mjs",
    } as const;
    const ts = {
      kind: "ts",
      configuration: tsConfiguration.value,
      checks: tsConfiguration.value,
      checksImport: "team.checks.js",
    } as const;
    const files = { checks: { mjs, ts } };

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
    const configuration = createRepoPath("custom.mjs");
    assert(configuration.outcome === "ok");
    const declaration = createRepoPath("custom.d.mts");
    assert(declaration.outcome === "ok");
    const checks = createRepoPath("custom.checks.mjs");
    assert(checks.outcome === "ok");
    const checksDeclaration = createRepoPath("custom.checks.d.mts");
    assert(checksDeclaration.outcome === "ok");
    const outputs = {
      kind: "mjs",
      configuration: configuration.value,
      declaration: declaration.value,
      checks: checks.value,
      checksDeclaration: checksDeclaration.value,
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
    const configuration = createRepoPath("custom.eslint.ts");
    assert(configuration.outcome === "ok");
    const checks = createRepoPath("custom.checks.ts");
    assert(checks.outcome === "ok");
    const outputs = {
      kind: "ts",
      configuration: configuration.value,
      checks: checks.value,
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
