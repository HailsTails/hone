import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { DEFAULT_TEST_FILES, type TestFiles } from "../../../../domain/settings/test-files.ts";
import { createFolderPatterns, createScopePatterns, createTestPatterns } from "./scope-patterns.ts";

const ROOT_IGNORES = [
  "**/*.d.ts",
  "**/*.d.mts",
  "**/*.d.cts",
  "**/node_modules/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/.git/**",
  "vendor/**",
];

const NESTED_IGNORES = [
  "**/*.d.ts",
  "**/*.d.mts",
  "**/*.d.cts",
  "**/node_modules/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/.git/**",
];

describe("createScopePatterns", () => {
  it("reaches tests by each test suffix, as .ts or .tsx only, past declaration files, generated folders and a root vendor", () => {
    const testFiles: TestFiles = DEFAULT_TEST_FILES;

    const patterns = createScopePatterns({ scope: "tests", testFiles, sliceDirectory: undefined });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}"],
      ignores: ROOT_IGNORES,
    });
  });

  it("reaches tests in each declared test folder", () => {
    const testFiles: TestFiles = {
      suffixes: ["test"],
      folders: ["__tests__"],
      integrationSuffixes: [],
    };

    const patterns = createScopePatterns({ scope: "tests", testFiles, sliceDirectory: undefined });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: ["**/__tests__/**/*.{ts,tsx}", "**/*.test.{ts,tsx}"],
      ignores: ROOT_IGNORES,
    });
  });

  it("leaves integration tests out of unit tests, named alone or before a test suffix", () => {
    const testFiles: TestFiles = DEFAULT_TEST_FILES;

    const patterns = createScopePatterns({
      scope: "unit-tests",
      testFiles,
      sliceDirectory: undefined,
    });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}"],
      ignores: [
        ...ROOT_IGNORES,
        "**/*.integration.{ts,tsx}",
        "**/*.integration.test.{ts,tsx}",
        "**/*.integration.spec.{ts,tsx}",
      ],
    });
  });

  it("names an integration suffix that is also a test suffix only before a test suffix", () => {
    const testFiles: TestFiles = {
      suffixes: ["test", "integration"],
      folders: [],
      integrationSuffixes: ["integration"],
    };

    const patterns = createScopePatterns({
      scope: "unit-tests",
      testFiles,
      sliceDirectory: undefined,
    });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: ["**/*.test.{ts,tsx}", "**/*.integration.{ts,tsx}"],
      ignores: [
        ...ROOT_IGNORES,
        "**/*.integration.test.{ts,tsx}",
        "**/*.integration.integration.{ts,tsx}",
      ],
    });
  });

  it("reaches production as every TypeScript source outside test folders and test suffixes of any TypeScript extension", () => {
    const testFiles: TestFiles = {
      suffixes: ["test"],
      folders: ["__tests__"],
      integrationSuffixes: [],
    };

    const patterns = createScopePatterns({
      scope: "production",
      testFiles,
      sliceDirectory: undefined,
    });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: ["**/*.{ts,tsx,mts,cts}"],
      ignores: [...ROOT_IGNORES, "**/__tests__/**", "**/*.test.{ts,tsx,mts,cts}"],
    });
  });

  it("leaves the root vendor ignore out of a slice below the root", () => {
    const sliceDirectory = createRepoPath("packages/app");
    assert(sliceDirectory.outcome === "ok");

    const patterns = createScopePatterns({
      scope: "tests",
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: sliceDirectory.value,
    });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}"],
      ignores: NESTED_IGNORES,
    });
  });

  it("reaches every .ts or .tsx file as a test in a slice inside a test folder", () => {
    const testFiles: TestFiles = { suffixes: ["test"], folders: ["e2e"], integrationSuffixes: [] };
    const sliceDirectory = createRepoPath("e2e/app");
    assert(sliceDirectory.outcome === "ok");

    const patterns = createScopePatterns({
      scope: "tests",
      testFiles,
      sliceDirectory: sliceDirectory.value,
    });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: ["**/*.{ts,tsx}"],
      ignores: NESTED_IGNORES,
    });
  });

  it("reaches no production file in a slice inside a test folder", () => {
    const testFiles: TestFiles = { suffixes: ["test"], folders: ["e2e"], integrationSuffixes: [] };
    const sliceDirectory = createRepoPath("e2e/app");
    assert(sliceDirectory.outcome === "ok");

    const patterns = createScopePatterns({
      scope: "production",
      testFiles,
      sliceDirectory: sliceDirectory.value,
    });

    expect(patterns).toStrictEqual({ reach: "nothing" });
  });

  it("reaches nothing in a slice inside a root vendor folder", () => {
    const sliceDirectory = createRepoPath("vendor/lib");
    assert(sliceDirectory.outcome === "ok");

    const patterns = createScopePatterns({
      scope: "tests",
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: sliceDirectory.value,
    });

    expect(patterns).toStrictEqual({ reach: "nothing" });
  });

  it("reaches nothing in a slice inside a generated folder", () => {
    const sliceDirectory = createRepoPath("packages/dist");
    assert(sliceDirectory.outcome === "ok");

    const patterns = createScopePatterns({
      scope: "tests",
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: sliceDirectory.value,
    });

    expect(patterns).toStrictEqual({ reach: "nothing" });
  });

  it("escapes glob characters in a declared folder and suffix", () => {
    const testFiles: TestFiles = {
      suffixes: ["t+st"],
      folders: ["(tests)"],
      integrationSuffixes: [],
    };

    const patterns = createScopePatterns({ scope: "tests", testFiles, sliceDirectory: undefined });

    expect(patterns).toStrictEqual({
      reach: "patterns",
      files: [String.raw`**/\(tests\)/**/*.{ts,tsx}`, String.raw`**/*.t\+st.{ts,tsx}`],
      ignores: ROOT_IGNORES,
    });
  });
});

describe("createTestPatterns", () => {
  it("names test folders and suffixes of any TypeScript extension, and no other folder", () => {
    const testFiles: TestFiles = {
      suffixes: ["test"],
      folders: ["__tests__"],
      integrationSuffixes: [],
    };

    const patterns = createTestPatterns({ testFiles, sliceDirectory: undefined });

    expect(patterns).toStrictEqual(["**/__tests__/**", "**/*.test.{ts,tsx,mts,cts}"]);
  });

  it("names every file in a slice inside a test folder", () => {
    const slice = createRepoPath("packages/__tests__/app");
    assert(slice.outcome === "ok");
    const testFiles: TestFiles = {
      suffixes: ["test"],
      folders: ["__tests__"],
      integrationSuffixes: [],
    };

    const patterns = createTestPatterns({ testFiles, sliceDirectory: slice.value });

    expect(patterns).toStrictEqual(["**/*.{ts,tsx,mts,cts}"]);
  });
});

describe("createFolderPatterns", () => {
  it("reaches every source file for the repository root", () => {
    const patterns = createFolderPatterns({ folder: ".", sliceDirectory: undefined });

    expect(patterns).toEqual(["**/*.{ts,tsx,mts,cts}"]);
  });

  it("reaches the source files under a folder, whose name it takes literally", () => {
    const paths = { folder: "app/[id]" };
    assert(areRepoPaths(paths));

    const patterns = createFolderPatterns({ folder: paths.folder, sliceDirectory: undefined });

    expect(patterns).toEqual(["app/\\[id\\]/**/*.{ts,tsx,mts,cts}"]);
  });

  it("names a folder inside a package from that package", () => {
    const paths = { folder: "packages/app/ui", slice: "packages/app" };
    assert(areRepoPaths(paths));

    const patterns = createFolderPatterns({ folder: paths.folder, sliceDirectory: paths.slice });

    expect(patterns).toEqual(["ui/**/*.{ts,tsx,mts,cts}"]);
  });

  it.each(["packages", "packages/app"])(
    "reaches every source file of a package that sits in the folder %s",
    (folder) => {
      const paths = { folder, slice: "packages/app" };
      assert(areRepoPaths(paths));

      const patterns = createFolderPatterns({ folder: paths.folder, sliceDirectory: paths.slice });

      expect(patterns).toEqual(["**/*.{ts,tsx,mts,cts}"]);
    },
  );

  it.each([
    { name: "one whose name the package's begins", folder: "packages/app-ui" },
    { name: "one whose name begins the package's", folder: "packages/ap" },
  ])("reaches nothing for a folder beside the package, even $name", ({ folder }) => {
    const paths = { folder, slice: "packages/app" };
    assert(areRepoPaths(paths));

    const patterns = createFolderPatterns({ folder: paths.folder, sliceDirectory: paths.slice });

    expect(patterns).toEqual([]);
  });
});
