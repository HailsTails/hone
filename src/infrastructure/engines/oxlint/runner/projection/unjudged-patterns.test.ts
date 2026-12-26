import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createUnjudgedPatterns } from "./unjudged-patterns.ts";

describe("createUnjudgedPatterns", () => {
  it("names the outermost folder that holds no judged file, once for every file under it", () => {
    const paths = {
      judged: "src/a.ts",
      first: "src/vendor/one/b.ts",
      second: "src/vendor/two/c.ts",
    };
    assert(areRepoPaths(paths));
    const { judged, first, second } = paths;
    const unjudged = [first, second];

    const patterns = createUnjudgedPatterns({ directory: undefined, judged: [judged], unjudged });

    expect(patterns).toEqual(["./src/vendor/**"]);
  });

  it("names a file on its own when its folder also holds a judged file", () => {
    const paths = { judged: "src/a.ts", unjudged: "src/b.ts" };
    assert(areRepoPaths(paths));
    const { judged, unjudged } = paths;

    const patterns = createUnjudgedPatterns({
      directory: undefined,
      judged: [judged],
      unjudged: [unjudged],
    });

    expect(patterns).toEqual(["./src/b.ts"]);
  });

  it("names folders from the package's own directory, with glob characters escaped", () => {
    const paths = {
      judged: "packages/app/src/a.ts",
      unjudged: "packages/app/[old]/b.ts",
      directory: "packages/app",
    };
    assert(areRepoPaths(paths));
    const { judged, unjudged, directory } = paths;

    const patterns = createUnjudgedPatterns({
      directory,
      judged: [judged],
      unjudged: [unjudged],
    });

    expect(patterns).toEqual([String.raw`./\[old\]/**`]);
  });
});
