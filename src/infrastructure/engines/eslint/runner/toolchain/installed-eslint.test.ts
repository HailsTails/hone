import { describe, expect, it } from "vitest";

import { installedEslint } from "./installed-eslint.ts";

describe("installedEslint", () => {
  it("holds the installed ESLint class with its version", () => {
    const { ESLint } = installedEslint;

    const { version } = ESLint;

    expect(version).toMatch(/^\d+\.\d+\.\d+/);
  });
});
