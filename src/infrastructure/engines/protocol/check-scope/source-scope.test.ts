import { describe, expect, it } from "vitest";

import { DEFAULT_TEST_FILES } from "../../../../domain/settings/test-files.ts";
import {
  fileRoleOf,
  mapFileToCheckReach,
  mapFileToCheckScopes,
  mapFileToFolderScope,
  mapFileToScriptEligibility,
  mapTestFileToKind,
  testFileEligibility,
  typeScriptSourceEligibility,
  typeScriptSourceKindOf,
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

describe("fileRoleOf", () => {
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
    const roleAgain = fileRoleOf({ file, testFiles });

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
    const kindAgain = mapTestFileToKind({ file, testFiles });

    expect(kindAgain).toBe(kind);
  });
});

describe("testFileEligibility", () => {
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
    const eligibility = testFileEligibility({ file, testFiles: DEFAULT_TEST_FILES });

    expect(eligibility).toBe(expected);
  });

  it.each([
    { file: "src/order.spec.ts", expected: "eligible" },
    { file: "src/__tests__/order.ts", expected: "eligible" },
    { file: "src/__tests__/order.tsx", expected: "eligible" },
    { file: "src/__tests__/order.mts", expected: "skipped" },
    { file: "src/order.test.ts", expected: "skipped" },
  ])("scopes $file as $expected under declared test files", ({ file, expected }) => {
    const eligibility = testFileEligibility({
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
    const sourceKind = typeScriptSourceKindOf({ file, testFiles: DEFAULT_TEST_FILES });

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
    const found = mapFileToCheckReach({ file, testFiles: DEFAULT_TEST_FILES, scope });

    expect(found).toBe(reach);
  });
});
