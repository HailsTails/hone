import { assert, describe, expect, it } from "vitest";

import type { ProjectionFailure } from "../../../domain/report/projection-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapProjectionFailureToFields } from "./projection-failure-fields.ts";

const PROJECT_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop";

describe("mapProjectionFailureToFields", () => {
  it("words file-unremovable", () => {
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const failure: ProjectionFailure = {
      kind: "file-unremovable",
      file: file.value,
      detail: "EACCES",
    };

    const worded = mapProjectionFailureToFields({ failure });

    expect(worded).toEqual([
      "file-unremovable",
      "hone.eslint.ts",
      "could not remove the projection file:",
      "EACCES",
    ]);
  });

  it("words an out-of-date projection", () => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const failure: ProjectionFailure = {
      kind: "projection-stale",
      problem: {
        scope: "projection",
        engine: { name: "eslint" },
        state: "out-of-date",
        file: file.value,
      },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapProjectionFailureToFields({ failure });

    expect(worded).toEqual([
      "projection-stale",
      expect.stringMatching(
        /^eslint out-of-date: hone\.eslint\.mjs .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    ]);
  });

  it("words a missing slice", () => {
    const file = createRepoPath("packages/ui/hone.eslint.mjs");
    assert(file.outcome === "ok");
    const failure: ProjectionFailure = {
      kind: "projection-stale",
      problem: { scope: "slice", engine: { name: "eslint" }, state: "missing", file: file.value },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapProjectionFailureToFields({ failure });

    expect(worded).toEqual([
      "projection-stale",
      expect.stringMatching(
        /^eslint missing packages\/ui\/hone\.eslint\.mjs: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    ]);
  });

  it("words a projection of an engine that did not run", () => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const failure: ProjectionFailure = {
      kind: "projection-stale",
      problem: {
        kind: "engine-not-run",
        engine: { name: "eslint" },
        projection: "missing",
        file: file.value,
      },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapProjectionFailureToFields({ failure });

    expect(worded).toEqual([
      "projection-stale",
      expect.stringMatching(
        /^engine-not-run eslint missing: hone\.eslint\.mjs .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    ]);
  });
});
