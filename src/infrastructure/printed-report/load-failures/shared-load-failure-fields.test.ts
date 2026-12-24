import { assert, describe, expect, it } from "vitest";

import type { SharedLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapSharedLoadFailureToFields } from "./shared-load-failure-fields.ts";

const PROJECT_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop";

describe("mapSharedLoadFailureToFields, failures worded under another kind", () => {
  it.each<{
    readonly name: string;
    readonly failure: SharedLoadFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "an engine the rule set does not run the check on",
      failure: {
        kind: "mechanism-not-allowed",
        address: "loop-keyword#loops",
        mechanism: "walker",
      },
      fields: ["engine-not-allowed", "loop-keyword#loops", "walker:", expect.any(String)],
    },
    {
      name: "a check the engine does not hold",
      failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      fields: ["check-missing", "loop-keyword#loops", "walker"],
    },
    {
      name: "a measurement child that did not finish",
      failure: {
        kind: "measurement-unfinished",
        failure: {
          kind: "policy-invalid",
          parserText: { kind: "parser-text", parser: "node", text: "bad executable" },
        },
      },
      fields: ["unexpected-error", expect.any(String), "bad executable"],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapSharedLoadFailureToFields({ failure });

    expect(worded).toEqual(fields);
  });
});

describe("mapSharedLoadFailureToFields, failures that name a repository path", () => {
  it("words file-unremovable", () => {
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "file-unremovable",
      file: file.value,
      detail: "EACCES",
    };

    const worded = mapSharedLoadFailureToFields({ failure });

    expect(worded).toEqual(["file-unremovable", "hone.eslint.ts", expect.any(String), "EACCES"]);
  });

  it("words an out-of-date projection", () => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "projection-stale",
      problem: {
        scope: "projection",
        engine: { name: "eslint" },
        state: "out-of-date",
        file: file.value,
      },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapSharedLoadFailureToFields({ failure });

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
    const failure: SharedLoadFailure = {
      kind: "projection-stale",
      problem: { scope: "slice", engine: { name: "eslint" }, state: "missing", file: file.value },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapSharedLoadFailureToFields({ failure });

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
    const failure: SharedLoadFailure = {
      kind: "projection-stale",
      problem: {
        kind: "engine-not-run",
        engine: { name: "eslint" },
        projection: "missing",
        file: file.value,
      },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapSharedLoadFailureToFields({ failure });

    expect(worded).toEqual([
      "projection-stale",
      expect.stringMatching(
        /^engine-not-run eslint missing: hone\.eslint\.mjs .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    ]);
  });
});
