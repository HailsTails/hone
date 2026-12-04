import { expect, it } from "vitest";

import { DEFAULT_TEST_FILES } from "./test-files.ts";

it("names test files by the test and spec suffixes, and integration tests by the integration suffix", () => {
  const defaults = DEFAULT_TEST_FILES;

  expect(defaults).toEqual({
    suffixes: ["test", "spec"],
    folders: [],
    integrationSuffixes: ["integration"],
  });
});
