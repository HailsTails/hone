import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createUnjudgedPatterns } from "./unjudged-patterns.ts";

describe("createUnjudgedPatterns", () => {
  it("names the outermost folder that holds no judged file, once for every file under it", () => {
    const paths = everyOk({
      entries: ["src/a.ts", "src/vendor/one/b.ts", "src/vendor/two/c.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [judged, ...unjudged] = paths.value;

    const patterns = createUnjudgedPatterns({ directory: undefined, judged: [judged], unjudged });

    expect(patterns).toEqual(["./src/vendor/**"]);
  });

  it("names a file on its own when its folder also holds a judged file", () => {
    const paths = everyOk({
      entries: ["src/a.ts", "src/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [judged, unjudged] = paths.value;

    const patterns = createUnjudgedPatterns({
      directory: undefined,
      judged: [judged],
      unjudged: [unjudged],
    });

    expect(patterns).toEqual(["./src/b.ts"]);
  });

  it("names folders from the package's own directory, with glob characters escaped", () => {
    const paths = everyOk({
      entries: ["packages/app/src/a.ts", "packages/app/[old]/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [judged, unjudged] = paths.value;
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const patterns = createUnjudgedPatterns({
      directory: directory.value,
      judged: [judged],
      unjudged: [unjudged],
    });

    expect(patterns).toEqual([String.raw`./\[old\]/**`]);
  });
});
