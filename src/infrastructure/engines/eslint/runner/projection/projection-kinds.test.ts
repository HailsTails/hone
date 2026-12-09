import { describe, expect, it } from "vitest";

import { createChecksProjectionOutputs, listChecksProjectionOutputs } from "./projection-kinds.ts";

describe("createChecksProjectionOutputs", () => {
  it("names hone.eslint.mjs, the checks file and their declarations for the mjs kind", () => {
    const outputs = createChecksProjectionOutputs({ kind: "mjs" });

    expect(outputs).toEqual({
      kind: "mjs",
      configuration: "hone.eslint.mjs",
      declaration: "hone.eslint.d.mts",
      checks: "hone.eslint.checks.mjs",
      checksDeclaration: "hone.eslint.checks.d.mts",
      checksImport: "hone.eslint.checks.mjs",
    });
  });

  it("names hone.eslint.ts and the checks file for the ts kind, imported as JavaScript", () => {
    const outputs = createChecksProjectionOutputs({ kind: "ts" });

    expect(outputs).toEqual({
      kind: "ts",
      configuration: "hone.eslint.ts",
      checks: "hone.eslint.checks.ts",
      checksImport: "hone.eslint.checks.js",
    });
  });
});

describe("listChecksProjectionOutputs", () => {
  it("lists every file the mjs kind writes", () => {
    const files = listChecksProjectionOutputs("mjs");

    expect(files).toEqual([
      "hone.eslint.mjs",
      "hone.eslint.d.mts",
      "hone.eslint.checks.mjs",
      "hone.eslint.checks.d.mts",
    ]);
  });

  it("lists every file the ts kind writes", () => {
    const files = listChecksProjectionOutputs("ts");

    expect(files).toEqual(["hone.eslint.ts", "hone.eslint.checks.ts"]);
  });
});
