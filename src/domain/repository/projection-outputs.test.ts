import { assert, describe, expect, it } from "vitest";

import { excludeProjectionOutputs } from "./projection-outputs.ts";
import { createRepoPath } from "./repo-path.ts";

describe("excludeProjectionOutputs", () => {
  it("excludes exact projected paths and keeps same-name files outside selected roots", () => {
    const honeEslintFile = createRepoPath("hone.eslint.ts");
    assert(honeEslintFile.outcome === "ok");
    const srcHoneEslintFile = createRepoPath("src/hone.eslint.ts");
    assert(srcHoneEslintFile.outcome === "ok");
    const mainFile = createRepoPath("src/main.ts");
    assert(mainFile.outcome === "ok");

    const files = excludeProjectionOutputs({
      files: [honeEslintFile.value, srcHoneEslintFile.value, mainFile.value],
      outputs: new Set([honeEslintFile.value]),
    });

    expect(files).toEqual(["src/hone.eslint.ts", "src/main.ts"]);
  });
});
