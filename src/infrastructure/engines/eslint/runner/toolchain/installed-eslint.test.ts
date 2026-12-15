import { describe, expect, it } from "vitest";

import { loadInstalledEslint } from "./installed-eslint.ts";

describe("loadInstalledEslint", () => {
  it("loads the installed ESLint with its version", async () => {
    const loading = loadInstalledEslint;

    const installed = await loading();

    expect(installed.ESLint.version).toMatch(/^\d+\.\d+\.\d+/);
  });
});
