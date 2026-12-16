import { describe, expect, it } from "vitest";

import { eslintBoundaryFor, loadInstalledEslintBoundary } from "./eslint-boundary-load.ts";
import { installedEslint } from "./installed-eslint.ts";

describe("eslintBoundaryFor", () => {
  it("chooses the ESLint 9 boundary for an ESLint 9 release", async () => {
    const eslintBoundary = eslintBoundaryFor({ version: "9.39.5" });

    await expect(eslintBoundary).resolves.toMatchObject({
      outcome: "ok",
      value: { nearestLookup: { flags: ["v10_config_lookup_from_file"] } },
    });
  });

  it("chooses the ESLint 10 boundary for an ESLint 10 release", async () => {
    const eslintBoundary = eslintBoundaryFor({ version: "10.15.0" });

    await expect(eslintBoundary).resolves.toMatchObject({
      outcome: "ok",
      value: { nearestLookup: { flags: [] } },
    });
  });

  it("fails naming the release of an ESLint major that has no boundary", async () => {
    const eslintBoundary = eslintBoundaryFor({ version: "8.57.0" });

    await expect(eslintBoundary).resolves.toEqual({
      outcome: "failed",
      error: "no ESLint boundary exists for ESLint 8.57.0",
    });
  });
});

describe("loadInstalledEslintBoundary", () => {
  it("chooses the boundary of the installed ESLint's major", async () => {
    const expected = await eslintBoundaryFor({ version: installedEslint.ESLint.version });

    const boundary = await loadInstalledEslintBoundary();

    expect(boundary).toEqual(expected);
  });
});
