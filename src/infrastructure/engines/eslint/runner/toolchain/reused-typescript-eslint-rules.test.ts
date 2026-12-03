import { describe, expect, it } from "vitest";

import {
  readTypescriptEslintRules,
  reusedTypescriptEslintRules,
} from "./reused-typescript-eslint-rules.ts";

describe("reusedTypescriptEslintRules", () => {
  it("holds typescript-eslint's rules by their ids, each with its create function", () => {
    const { rules } = reusedTypescriptEslintRules;

    const parameterCount = rules["max-params"];

    expect(parameterCount).toEqual(
      expect.objectContaining({ meta: expect.any(Object), create: expect.any(Function) }),
    );
  });
});

describe("readTypescriptEslintRules", () => {
  it("holds no rules when the plugin package is not installed", async () => {
    const notInstalled: NodeJS.ErrnoException = new Error(
      "Cannot find package '@typescript-eslint/eslint-plugin' imported from /repository/x.ts",
    );
    notInstalled.code = "ERR_MODULE_NOT_FOUND";

    const read = await readTypescriptEslintRules({ load: () => Promise.reject(notInstalled) });

    expect(read).toEqual({ rules: {} });
  });

  it("fails as the load failed when a package the plugin needs is missing", async () => {
    const dependencyMissing: NodeJS.ErrnoException = new Error(
      "Cannot find package '@typescript-eslint/utils' imported from /repository/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
    );
    dependencyMissing.code = "ERR_MODULE_NOT_FOUND";

    const read = readTypescriptEslintRules({ load: () => Promise.reject(dependencyMissing) });

    await expect(read).rejects.toBe(dependencyMissing);
  });
});
