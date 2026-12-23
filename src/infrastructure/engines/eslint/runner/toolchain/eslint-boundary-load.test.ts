import { describe, expect, it } from "vitest";

import { loadEslintBoundary, loadInstalledEslintBoundary } from "./eslint-boundary-load.ts";
import { PROJECTION_DECLARATION_TEXT } from "./eslint-major-boundary.ts";
import { installedEslint } from "./installed-eslint.ts";

describe("loadEslintBoundary", () => {
  it("chooses the ESLint 9 boundary for an ESLint 9 release", async () => {
    const eslintBoundary = loadEslintBoundary({ version: "9.39.5" });

    await expect(eslintBoundary).resolves.toEqual({
      outcome: "ok",
      value: {
        nearestLookup: { flags: ["v10_config_lookup_from_file"] },
        declarationText: PROJECTION_DECLARATION_TEXT,
        reportDataOf: expect.any(Function),
      },
    });
  });

  it("chooses the ESLint 10 boundary for an ESLint 10 release", async () => {
    const eslintBoundary = loadEslintBoundary({ version: "10.15.0" });

    await expect(eslintBoundary).resolves.toEqual({
      outcome: "ok",
      value: {
        nearestLookup: { flags: [] },
        declarationText: PROJECTION_DECLARATION_TEXT,
        reportDataOf: expect.any(Function),
      },
    });
  });

  it("fails naming the release of an ESLint major that has no boundary", async () => {
    const eslintBoundary = loadEslintBoundary({ version: "8.57.0" });

    await expect(eslintBoundary).resolves.toEqual({
      outcome: "failed",
      error: { kind: "eslint-major-unsupported", version: "8.57.0" },
    });
  });
});

describe("loadInstalledEslintBoundary", () => {
  it("chooses the boundary of the installed ESLint's major", async () => {
    const expected = await loadEslintBoundary({ version: installedEslint.ESLint.version });

    const boundary = await loadInstalledEslintBoundary();

    expect(boundary).toEqual(expected);
  });
});
