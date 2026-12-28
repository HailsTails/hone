import { assert, describe, expect, it } from "vitest";

import { isRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { DEFAULT_TEST_FILES } from "../../../../domain/settings/test-files.ts";
import {
  mapFileToRole,
  mapFileToCheckReach,
  mapFileToCheckScopes,
  mapFileToFolderScope,
  mapFileToScriptEligibility,
  mapTestFileToKind,
  mapFileToTestEligibility,
  typeScriptSourceEligibility,
  mapFileToSourceKind,
} from "./source-scope.ts";

describe("mapFileToFolderScope", () => {
  it.each([
    { name: "node_modules at root", file: "node_modules/a.ts", expected: "generated" },
    { name: "node_modules nested", file: "src/a/node_modules/b.ts", expected: "generated" },
    { name: "dist at root", file: "dist/a.ts", expected: "generated" },
    { name: "dist nested", file: "src/a/dist/b.ts", expected: "generated" },
    { name: "build at root", file: "build/a.ts", expected: "generated" },
    { name: "build nested", file: "src/a/build/b.ts", expected: "generated" },
    { name: "coverage at root", file: "coverage/a.ts", expected: "generated" },
    { name: "coverage nested", file: "src/a/coverage/b.ts", expected: "generated" },
    { name: ".git at root", file: ".git/a.ts", expected: "generated" },
    { name: ".git nested", file: "src/a/.git/b.ts", expected: "generated" },
    { name: "vendor at root", file: "vendor/a.ts", expected: "generated" },
    { name: "vendor at root with depth", file: "vendor/a/b.ts", expected: "generated" },
    { name: "vendor nested", file: "src/vendor/a.ts", expected: "authored" },
    { name: "plain file", file: "src/a/b.ts", expected: "authored" },
    { name: "root file", file: "a.ts", expected: "authored" },
    { name: "file named like a generated folder", file: "src/dist.ts", expected: "authored" },
  ])("scopes $name as $expected", ({ file, expected }) => {
    const scope = mapFileToFolderScope({ file });

    expect(scope).toBe(expected);
  });
});

describe("mapFileToRole", () => {
  it.each([
    {
      file: "src/order.test.ts",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      role: "test",
    },
    {
      file: "src/order.spec.ts",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      role: "source",
    },
    {
      file: "src/order.spec.ts",
      testFiles: { suffixes: ["spec"], folders: [], integrationSuffixes: ["integration"] },
      role: "test",
    },
    {
      file: "src/order.test.ts",
      testFiles: { suffixes: ["spec"], folders: [], integrationSuffixes: ["integration"] },
      role: "source",
    },
    {
      file: "src/order.test.mjs",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      role: "test",
    },
    {
      file: "src/test.ts",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      role: "source",
    },
    {
      file: "test/order.ts",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      role: "source",
    },
    {
      file: "src/__tests__/order.ts",
      testFiles: {
        suffixes: ["test"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      role: "test",
    },
    {
      file: "src/__tests__/order.ts",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      role: "source",
    },
    {
      file: "src/__tests__.ts",
      testFiles: {
        suffixes: ["test"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      role: "source",
    },
  ] as const)("names $file a $role file under $testFiles", ({ file, testFiles, role }) => {
    assert(isRepoPath(file));

    const roleAgain = mapFileToRole({ file, testFiles });

    expect(roleAgain).toBe(role);
  });

  it.each([
    { file: "web/order.check.ts", role: "test" },
    { file: "web/suites/order.ts", role: "test" },
    { file: "web/order.test.ts", role: "source" },
    { file: "web/__tests__/order.ts", role: "source" },
    { file: "api/order.test.ts", role: "test" },
    { file: "api/order.check.ts", role: "source" },
  ])("names $file a $role file where web names its own tests", ({ file, role }) => {
    const paths = { file, web: "web" };
    assert(areRepoPaths(paths));

    const roleAgain = mapFileToRole({
      file: paths.file,
      testFiles: {
        suffixes: ["test"],
        folders: ["__tests__"],
        integrationSuffixes: [],
        inFolders: [
          { within: paths.web, suffixes: ["check"], folders: ["suites"], integrationSuffixes: [] },
        ],
      },
    });

    expect(roleAgain).toBe(role);
  });
});

describe("mapTestFileToKind", () => {
  it.each([
    { file: "src/order.integration.test.ts", testFiles: DEFAULT_TEST_FILES, kind: "integration" },
    { file: "src/order.integration.spec.tsx", testFiles: DEFAULT_TEST_FILES, kind: "integration" },
    { file: "src/order.test.ts", testFiles: DEFAULT_TEST_FILES, kind: "unit" },
    { file: "src/integration.test.ts", testFiles: DEFAULT_TEST_FILES, kind: "unit" },
    { file: "src/integration/order.test.ts", testFiles: DEFAULT_TEST_FILES, kind: "unit" },
    { file: "src/order.integration.helper.test.ts", testFiles: DEFAULT_TEST_FILES, kind: "unit" },
    {
      file: "src/__tests__/order.integration.ts",
      testFiles: {
        suffixes: ["test"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      kind: "integration",
    },
    {
      file: "src/order.slow.test.ts",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["slow"] },
      kind: "integration",
    },
    {
      file: "src/order.integration.test.ts",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
      kind: "unit",
    },
  ] as const)("names $file a $kind test", ({ file, testFiles, kind }) => {
    assert(isRepoPath(file));

    const kindAgain = mapTestFileToKind({ file, testFiles });

    expect(kindAgain).toBe(kind);
  });

  it.each([
    { file: "web/order.slow.check.ts", kind: "integration" },
    { file: "web/order.integration.check.ts", kind: "unit" },
    { file: "api/order.integration.test.ts", kind: "integration" },
  ])("names $file a $kind test where web names its own tests", ({ file, kind }) => {
    const paths = { file, web: "web" };
    assert(areRepoPaths(paths));

    const kindAgain = mapTestFileToKind({
      file: paths.file,
      testFiles: {
        ...DEFAULT_TEST_FILES,
        inFolders: [
          { within: paths.web, suffixes: ["check"], folders: [], integrationSuffixes: ["slow"] },
        ],
      },
    });

    expect(kindAgain).toBe(kind);
  });
});

describe("mapFileToTestEligibility", () => {
  it.each([
    { file: "src/order.test.ts", expected: "eligible" },
    { file: "src/order.test.tsx", expected: "eligible" },
    { file: "src/order.spec.ts", expected: "eligible" },
    { file: "src/order.spec.tsx", expected: "eligible" },
    { file: "src/order.spec.mts", expected: "skipped" },
    { file: "src/order.spec.cts", expected: "skipped" },
    { file: "src/order.test.mts", expected: "skipped" },
    { file: "src/order.test.cts", expected: "skipped" },
    { file: "src/order.d.ts", expected: "skipped" },
    { file: "src/__tests__/order.ts", expected: "skipped" },
    { file: "node_modules/order.test.ts", expected: "skipped" },
  ])("scopes $file as $expected under the default test files", ({ file, expected }) => {
    assert(isRepoPath(file));

    const eligibility = mapFileToTestEligibility({ file, testFiles: DEFAULT_TEST_FILES });

    expect(eligibility).toBe(expected);
  });

  it.each([
    { file: "src/order.spec.ts", expected: "eligible" },
    { file: "src/__tests__/order.ts", expected: "eligible" },
    { file: "src/__tests__/order.tsx", expected: "eligible" },
    { file: "src/__tests__/order.mts", expected: "skipped" },
    { file: "src/order.test.ts", expected: "skipped" },
  ])("scopes $file as $expected under declared test files", ({ file, expected }) => {
    assert(isRepoPath(file));

    const eligibility = mapFileToTestEligibility({
      file,
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
    });

    expect(eligibility).toBe(expected);
  });
});

const TYPESCRIPT_SOURCES = [
  { file: "src/route.ts", kind: "production", eligibility: "eligible" },
  { file: "src/route.spec.tsx", kind: "test", eligibility: "eligible" },
  { file: "src/route.test.ts", kind: "test", eligibility: "eligible" },
  { file: "src/route.test.mts", kind: "skipped", eligibility: "eligible" },
  { file: "src/route.spec.cts", kind: "skipped", eligibility: "eligible" },
  { file: "src/route.check.ts", kind: "production", eligibility: "eligible" },
  { file: "src/route.cts", kind: "production", eligibility: "eligible" },
  { file: "src/route.d.mts", kind: "skipped", eligibility: "skipped" },
  { file: "src/route.d.tsx", kind: "production", eligibility: "eligible" },
  { file: "dist/route.spec.ts", kind: "skipped", eligibility: "skipped" },
  { file: "src/route.js", kind: "skipped", eligibility: "skipped" },
] as const;

describe("TypeScript source eligibility", () => {
  it.each(TYPESCRIPT_SOURCES)("classifies $file as $kind", ({ file, kind }) => {
    assert(isRepoPath(file));

    const sourceKind = mapFileToSourceKind({ file, testFiles: DEFAULT_TEST_FILES });

    expect(sourceKind).toBe(kind);
  });

  it.each(TYPESCRIPT_SOURCES)("reads $file as $eligibility", ({ file, eligibility }) => {
    const sourceEligibility = typeScriptSourceEligibility({ file });

    expect(sourceEligibility).toBe(eligibility);
  });
});

describe("mapFileToScriptEligibility", () => {
  it.each([
    { file: "src/route.ts", eligibility: "eligible" },
    { file: "src/route.tsx", eligibility: "eligible" },
    { file: "src/route.mts", eligibility: "eligible" },
    { file: "src/route.cts", eligibility: "eligible" },
    { file: "src/route.js", eligibility: "eligible" },
    { file: "src/route.jsx", eligibility: "eligible" },
    { file: "src/route.mjs", eligibility: "eligible" },
    { file: "src/route.cjs", eligibility: "eligible" },
    { file: "src/route.d.ts", eligibility: "eligible" },
    { file: "dist/route.js", eligibility: "skipped" },
    { file: "src/route.json", eligibility: "skipped" },
    { file: "src/route.js.map", eligibility: "skipped" },
  ])("finds $file $eligibility", ({ file, eligibility }) => {
    const scriptEligibility = mapFileToScriptEligibility({ file });

    expect(scriptEligibility).toBe(eligibility);
  });
});

describe("mapFileToCheckScopes", () => {
  it.each([
    { file: "src/route.ts", scopes: ["production"] },
    { file: "src/route.test.ts", scopes: ["tests", "unit-tests"] },
    { file: "src/route.integration.test.ts", scopes: ["tests"] },
    { file: "src/route.test.mts", scopes: [] },
    { file: "dist/route.ts", scopes: [] },
    { file: "src/route.d.ts", scopes: [] },
    { file: "src/route.js", scopes: [] },
  ])("places $file in $scopes", ({ file, scopes }) => {
    assert(isRepoPath(file));

    const placed = mapFileToCheckScopes({ file, testFiles: DEFAULT_TEST_FILES });

    expect(placed).toStrictEqual(scopes);
  });
});

describe("mapFileToCheckReach", () => {
  it.each([
    { file: "src/route.d.ts", scope: undefined, reach: "reached" },
    { file: "dist/route.js", scope: undefined, reach: "reached" },
    { file: "src/route.test.ts", scope: "tests", reach: "reached" },
    { file: "src/route.ts", scope: "tests", reach: "outside" },
    { file: "src/route.integration.test.ts", scope: "unit-tests", reach: "outside" },
    { file: "src/route.test.ts", scope: "unit-tests", reach: "reached" },
    { file: "src/route.ts", scope: "production", reach: "reached" },
    { file: "src/route.d.ts", scope: "production", reach: "outside" },
  ] as const)("finds $file $reach by a check scoped to $scope", ({ file, scope, reach }) => {
    assert(isRepoPath(file));

    const found = mapFileToCheckReach({ file, testFiles: DEFAULT_TEST_FILES, scope });

    expect(found).toBe(reach);
  });
});
