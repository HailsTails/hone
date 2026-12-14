import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import type { AnsweredFile } from "../../../../../domain/runner/checks-run-report.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createEslintProjectionFiles } from "../projection/projection-kinds.ts";
import {
  answeredWithin,
  declarationPathOf,
  mapSliceToRootSpecifier,
  mapSliceToTypedFiles,
  slicesOf,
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

describe("slicesOf", () => {
  it("names the root slice and one slice per package config, in code unit order, when each file looks up its nearest config", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", ...TRACKED] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [configuration, ...trackedPaths] = paths.value;

    const slices = slicesOf({
      trackedPaths,
      declared: [],
      lookup: "nearest-to-file",
      nestedRepositories: [],
      configuration,
    });

    expect(slices).toEqual({
      root: ROOT_SLICE,
      packages: [PACKAGE_A_SLICE, PACKAGE_B_TOOLS_SLICE],
    });
  });

  it("names only the root slice when only the repository root's config is looked up", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", ...TRACKED] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [configuration, ...trackedPaths] = paths.value;

    const slices = slicesOf({
      trackedPaths,
      declared: [],
      lookup: "repository-root",
      nestedRepositories: [],
      configuration,
    });

    expect(slices).toEqual({ root: ROOT_SLICE, packages: [] });
  });

  it("names no slice for a config inside a nested repository, which belongs to that repository", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", ...TRACKED] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [configuration, ...trackedPaths] = paths.value;

    const slices = slicesOf({
      trackedPaths,
      declared: [],
      lookup: "nearest-to-file",
      nestedRepositories: ["packages/a"],
      configuration,
    });

    expect(slices).toEqual({
      root: ROOT_SLICE,
      packages: [PACKAGE_B_TOOLS_SLICE],
    });
  });

  it("names a declared folder once when it is also configured, and adds one that is only declared", () => {
    const paths = everyOk({
      entries: ["packages/c", "packages/a", "hone.eslint.mjs", ...TRACKED] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [packagesC, packagesA, honeEslint, ...trackedPaths] = paths.value;

    const slices = slicesOf({
      trackedPaths,
      declared: [packagesC, packagesA],
      lookup: "nearest-to-file",
      nestedRepositories: [],
      configuration: honeEslint,
    });

    expect(slices).toEqual({
      root: ROOT_SLICE,
      packages: [PACKAGE_A_SLICE, PACKAGE_B_TOOLS_SLICE, PACKAGE_C_SLICE],
    });
  });

  it("names a declared folder even when only the repository root's config is looked up", () => {
    const paths = everyOk({
      entries: ["packages/c", "hone.eslint.mjs", ...TRACKED] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [packagesC, honeEslint, ...trackedPaths] = paths.value;

    const slices = slicesOf({
      trackedPaths,
      declared: [packagesC],
      lookup: "repository-root",
      nestedRepositories: [],
      configuration: honeEslint,
    });

    expect(slices).toEqual({ root: ROOT_SLICE, packages: [PACKAGE_C_SLICE] });
  });
});

describe("slicesOf, for the ts projection kind", () => {
  it("names each slice's file after the typed configuration it is given", () => {
    const paths = everyOk({
      entries: ["eslint.config.ts", "packages/a/eslint.config.ts", "hone.eslint.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [eslintConfig, aEslintConfig, honeEslint] = paths.value;

    const slices = slicesOf({
      trackedPaths: [eslintConfig, aEslintConfig],
      declared: [],
      lookup: "nearest-to-file",
      nestedRepositories: [],
      configuration: honeEslint,
    });

    expect(slices).toEqual({
      root: { directory: undefined, file: "hone.eslint.ts" },
      packages: [{ directory: "packages/a", file: "packages/a/hone.eslint.ts" }],
    });
  });
});

describe("declarationPathOf", () => {
  it("places the declaration at the repository root for the root slice", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", "hone.eslint.d.mts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [honeEslint, honeEslintD] = paths.value;

    const path = declarationPathOf({
      slice: { directory: undefined, file: honeEslint },
      declaration: honeEslintD,
    });

    expect(path).toBe("hone.eslint.d.mts");
  });

  it("places the declaration in a package slice's folder", () => {
    const paths = everyOk({
      entries: ["packages/a", "packages/a/hone.eslint.mjs", "hone.eslint.d.mts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [packagesA, honeEslint, honeEslintD] = paths.value;

    const path = declarationPathOf({
      slice: {
        directory: packagesA,
        file: honeEslint,
      },
      declaration: honeEslintD,
    });

    expect(path).toBe("packages/a/hone.eslint.d.mts");
  });
});

describe("slicesOf, declared folders and nested repositories", () => {
  it("names no slice for a declared folder that is a nested repository or inside one", () => {
    const paths = everyOk({
      entries: ["vendor/lib", "vendor/lib/tools", "packages/c", "hone.eslint.mjs"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [vendorLib, libTools, packagesC, honeEslint] = paths.value;

    const slices = slicesOf({
      trackedPaths: [],
      declared: [vendorLib, libTools, packagesC],
      lookup: "repository-root",
      nestedRepositories: ["vendor/lib"],
      configuration: honeEslint,
    });

    expect(slices).toEqual({ root: ROOT_SLICE, packages: [PACKAGE_C_SLICE] });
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
    const paths = everyOk({
      entries: [
        "packages/a/src/a.ts",
        "packages/ab/src/a.ts",
        "kept.ts",
        "hone.eslint.mjs",
      ] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [aFile, abFile, keptFile, honeEslint] = paths.value;

    const answered = answeredWithin({
      answered: [
        { ...CLASS_KEYWORD_ANSWER, file: aFile },
        { ...SYMPTOM_ANSWER, file: abFile },
        { ...SYMPTOM_ANSWER, file: keptFile },
      ],
      slice: { directory: undefined, file: honeEslint },
    });

    expect(answered).toEqual([
      { ...CLASS_KEYWORD_ANSWER, file: "packages/a/src/a.ts" },
      { ...SYMPTOM_ANSWER, file: "packages/ab/src/a.ts" },
      { ...SYMPTOM_ANSWER, file: "kept.ts" },
    ]);
  });

  it("keeps only the answers under a package folder, relative to that folder, and not those of a folder sharing its prefix", () => {
    const paths = everyOk({
      entries: [
        "packages/a/src/a.ts",
        "packages/ab/src/a.ts",
        "kept.ts",
        "packages/a",
        "packages/a/hone.eslint.mjs",
      ] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [aFile, abFile, keptFile, packagesA, honeEslint] = paths.value;

    const answered = answeredWithin({
      answered: [
        { ...CLASS_KEYWORD_ANSWER, file: aFile },
        { ...SYMPTOM_ANSWER, file: abFile },
        { ...SYMPTOM_ANSWER, file: keptFile },
      ],
      slice: { directory: packagesA, file: honeEslint },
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
    const paths = everyOk({
      entries: ["packages/b/tools", "packages/b/tools/hone.eslint.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [directory, file] = paths.value;

    const specifier = mapSliceToRootSpecifier({
      slice: { directory, file },
      name: "hone.eslint.checks.js",
    });

    expect(specifier).toBe("../../../hone.eslint.checks.js");
  });
});

describe("mapSliceToTypedFiles", () => {
  it("gives a package slice's declaration as its typed file for the mjs kind", () => {
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const paths = everyOk({
      entries: ["packages/web", "packages/web/hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [directory, file] = paths.value;

    const typedFiles = mapSliceToTypedFiles({
      slice: { directory, file },
      outputs: projectionFiles.value.checks.mjs,
    });

    expect(typedFiles).toEqual(["packages/web/hone.eslint.d.mts"]);
  });

  it("gives a package slice's own file as its typed file for the ts kind", () => {
    const projectionFiles = createEslintProjectionFiles();
    assert(projectionFiles.outcome === "ok");
    const paths = everyOk({
      entries: ["packages/web", "packages/web/hone.eslint.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [directory, file] = paths.value;

    const typedFiles = mapSliceToTypedFiles({
      slice: { directory, file },
      outputs: projectionFiles.value.checks.ts,
    });

    expect(typedFiles).toEqual(["packages/web/hone.eslint.ts"]);
  });
});
