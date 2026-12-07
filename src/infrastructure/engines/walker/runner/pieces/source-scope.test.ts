import { describe, expect, it } from "vitest";

import { DEFAULT_TEST_FILES, type TestFiles } from "../../../../../domain/settings/test-files.ts";
import {
  fileRoleOf,
  mapTestFileToKind,
  testFileEligibility,
  typeScriptSourceEligibility,
  typeScriptSourceKindOf,
} from "./source-scope.ts";

describe("fileRoleOf", () => {
  it.each<{ readonly file: string; readonly testFiles: TestFiles; readonly role: string }>([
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
  ])("names $file a $role file under $testFiles", ({ file, testFiles, role }) => {
    const roleAgain = fileRoleOf({ file, testFiles });

    expect(roleAgain).toBe(role);
  });
});

describe("mapTestFileToKind", () => {
  it.each<{ readonly file: string; readonly testFiles: TestFiles; readonly kind: string }>([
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
  ])("names $file a $kind test", ({ file, testFiles, kind }) => {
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

describe("TypeScript source eligibility", () => {
  it.each([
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
  ])("classifies $file as $kind", ({ file, kind, eligibility }) => {
    const sourceKind = typeScriptSourceKindOf({ file, testFiles: DEFAULT_TEST_FILES });

    expect(sourceKind).toBe(kind);

    const sourceEligibility = typeScriptSourceEligibility({ file });

    expect(sourceEligibility).toBe(eligibility);
  });
});
