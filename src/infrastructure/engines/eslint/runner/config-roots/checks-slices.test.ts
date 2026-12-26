import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import type { AnsweredFile } from "../../../../../domain/runner/checks-run-report.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import {
  answeredWithin,
  createDeclarationPath,
  mapSliceToRootSpecifier,
  createChecksSlices,
} from "./checks-slices.ts";

const TRACKED = [
  "eslint.config.mjs",
  "packages/b/tools/eslint.config.ts",
  "packages/a/eslint.config.js",
  "packages/a/src/a.ts",
] as const;

const ROOT_SLICE = { directory: undefined, file: "hone.eslint.mjs" };

const PACKAGE_A_SLICE = {
  directory: "packages/a",
  file: "packages/a/hone.eslint.mjs",
};

const PACKAGE_B_TOOLS_SLICE = {
  directory: "packages/b/tools",
  file: "packages/b/tools/hone.eslint.mjs",
};

const PACKAGE_C_SLICE = {
  directory: "packages/c",
  file: "packages/c/hone.eslint.mjs",
};

describe("createChecksSlices", () => {
  it("names the root slice and one slice per package config, in code unit order, when each file looks up its nearest config", () => {
    const configuration = createRepoPath("hone.eslint.mjs");
    assert(configuration.outcome === "ok");
    const trackedPaths = everyOk({ entries: TRACKED, resolve: createRepoPath });
    assert(trackedPaths.outcome === "ok");

    const slices = createChecksSlices({
      trackedPaths: trackedPaths.value,
      declared: [],
      lookup: "nearest-to-file",
      configuration: configuration.value,
    });

    expect(slices).toEqual({
      root: ROOT_SLICE,
      packages: [PACKAGE_A_SLICE, PACKAGE_B_TOOLS_SLICE],
    });
  });

  it("names only the root slice when only the repository root's config is looked up", () => {
    const configuration = createRepoPath("hone.eslint.mjs");
    assert(configuration.outcome === "ok");
    const trackedPaths = everyOk({ entries: TRACKED, resolve: createRepoPath });
    assert(trackedPaths.outcome === "ok");

    const slices = createChecksSlices({
      trackedPaths: trackedPaths.value,
      declared: [],
      lookup: "repository-root",
      configuration: configuration.value,
    });

    expect(slices).toEqual({ root: ROOT_SLICE, packages: [] });
  });

  it("names a declared folder once when it is also configured, and adds one that is only declared", () => {
    const packagesC = createRepoPath("packages/c");
    assert(packagesC.outcome === "ok");
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const configuration = createRepoPath("hone.eslint.mjs");
    assert(configuration.outcome === "ok");
    const trackedPaths = everyOk({ entries: TRACKED, resolve: createRepoPath });
    assert(trackedPaths.outcome === "ok");

    const slices = createChecksSlices({
      trackedPaths: trackedPaths.value,
      declared: [packagesC.value, packagesA.value],
      lookup: "nearest-to-file",
      configuration: configuration.value,
    });

    expect(slices).toEqual({
      root: ROOT_SLICE,
      packages: [PACKAGE_A_SLICE, PACKAGE_B_TOOLS_SLICE, PACKAGE_C_SLICE],
    });
  });

  it("names a declared folder even when only the repository root's config is looked up", () => {
    const packagesC = createRepoPath("packages/c");
    assert(packagesC.outcome === "ok");
    const configuration = createRepoPath("hone.eslint.mjs");
    assert(configuration.outcome === "ok");
    const trackedPaths = everyOk({ entries: TRACKED, resolve: createRepoPath });
    assert(trackedPaths.outcome === "ok");

    const slices = createChecksSlices({
      trackedPaths: trackedPaths.value,
      declared: [packagesC.value],
      lookup: "repository-root",
      configuration: configuration.value,
    });

    expect(slices).toEqual({ root: ROOT_SLICE, packages: [PACKAGE_C_SLICE] });
  });
});

describe("createChecksSlices, for the ts projection kind", () => {
  it("names each slice's file after the typed configuration it is given", () => {
    const eslintConfig = createRepoPath("eslint.config.ts");
    assert(eslintConfig.outcome === "ok");
    const aEslintConfig = createRepoPath("packages/a/eslint.config.ts");
    assert(aEslintConfig.outcome === "ok");
    const honeEslint = createRepoPath("hone.eslint.ts");
    assert(honeEslint.outcome === "ok");

    const slices = createChecksSlices({
      trackedPaths: [eslintConfig.value, aEslintConfig.value],
      declared: [],
      lookup: "nearest-to-file",
      configuration: honeEslint.value,
    });

    expect(slices).toEqual({
      root: { directory: undefined, file: "hone.eslint.ts" },
      packages: [{ directory: "packages/a", file: "packages/a/hone.eslint.ts" }],
    });
  });
});

describe("createDeclarationPath", () => {
  it("places the declaration at the repository root for the root slice", () => {
    const honeEslint = createRepoPath("hone.eslint.mjs");
    assert(honeEslint.outcome === "ok");
    const honeEslintD = createRepoPath("hone.eslint.d.mts");
    assert(honeEslintD.outcome === "ok");

    const path = createDeclarationPath({
      slice: { directory: undefined, file: honeEslint.value },
      declaration: honeEslintD.value,
    });

    expect(path).toBe("hone.eslint.d.mts");
  });

  it("places the declaration in a package slice's folder", () => {
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const honeEslint = createRepoPath("packages/a/hone.eslint.mjs");
    assert(honeEslint.outcome === "ok");
    const honeEslintD = createRepoPath("hone.eslint.d.mts");
    assert(honeEslintD.outcome === "ok");

    const path = createDeclarationPath({
      slice: {
        directory: packagesA.value,
        file: honeEslint.value,
      },
      declaration: honeEslintD.value,
    });

    expect(path).toBe("packages/a/hone.eslint.d.mts");
  });
});

const CLASS_KEYWORD_ANSWER = {
  ruleSet: TOOL_RULE_SET,
  symptom: "authored-class-or-this",
  check: "class-keyword",
} satisfies Omit<AnsweredFile, "file">;

const SYMPTOM_ANSWER = {
  ruleSet: TOOL_RULE_SET,
  symptom: "authored-class-or-this",
} satisfies Omit<AnsweredFile, "file">;

describe("answeredWithin", () => {
  it("keeps every answer for the root slice, with its repository paths", () => {
    const aFile = createRepoPath("packages/a/src/a.ts");
    assert(aFile.outcome === "ok");
    const abFile = createRepoPath("packages/ab/src/a.ts");
    assert(abFile.outcome === "ok");
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");
    const honeEslint = createRepoPath("hone.eslint.mjs");
    assert(honeEslint.outcome === "ok");

    const answered = answeredWithin({
      answered: [
        { ...CLASS_KEYWORD_ANSWER, file: aFile.value },
        { ...SYMPTOM_ANSWER, file: abFile.value },
        { ...SYMPTOM_ANSWER, file: keptFile.value },
      ],
      slice: { directory: undefined, file: honeEslint.value },
    });

    expect(answered).toEqual([
      { ...CLASS_KEYWORD_ANSWER, file: "packages/a/src/a.ts" },
      { ...SYMPTOM_ANSWER, file: "packages/ab/src/a.ts" },
      { ...SYMPTOM_ANSWER, file: "kept.ts" },
    ]);
  });

  it("keeps only the answers under a package folder, relative to that folder, and not those of a folder sharing its prefix", () => {
    const aFile = createRepoPath("packages/a/src/a.ts");
    assert(aFile.outcome === "ok");
    const abFile = createRepoPath("packages/ab/src/a.ts");
    assert(abFile.outcome === "ok");
    const keptFile = createRepoPath("kept.ts");
    assert(keptFile.outcome === "ok");
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const honeEslint = createRepoPath("packages/a/hone.eslint.mjs");
    assert(honeEslint.outcome === "ok");

    const answered = answeredWithin({
      answered: [
        { ...CLASS_KEYWORD_ANSWER, file: aFile.value },
        { ...SYMPTOM_ANSWER, file: abFile.value },
        { ...SYMPTOM_ANSWER, file: keptFile.value },
      ],
      slice: { directory: packagesA.value, file: honeEslint.value },
    });

    expect(answered).toEqual([{ ...CLASS_KEYWORD_ANSWER, file: "src/a.ts" }]);
  });
});

describe("mapSliceToRootSpecifier", () => {
  it("names a file at the repository root from the root slice's own folder", () => {
    const configuration = createRepoPath("hone.eslint.mjs");
    assert(configuration.outcome === "ok");

    const specifier = mapSliceToRootSpecifier({
      slice: { directory: undefined, file: configuration.value },
      name: "hone.eslint.checks.mjs",
    });

    expect(specifier).toBe("./hone.eslint.checks.mjs");
  });

  it("climbs one folder for each folder of a package slice's directory", () => {
    const directory = createRepoPath("packages/b/tools");
    assert(directory.outcome === "ok");
    const file = createRepoPath("packages/b/tools/hone.eslint.ts");
    assert(file.outcome === "ok");

    const specifier = mapSliceToRootSpecifier({
      slice: { directory: directory.value, file: file.value },
      name: "hone.eslint.checks.js",
    });

    expect(specifier).toBe("../../../hone.eslint.checks.js");
  });
});
