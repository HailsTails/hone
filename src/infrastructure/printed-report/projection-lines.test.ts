import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../domain/language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { projectionMissingLine, projectionProblemLine } from "./projection-lines.ts";

const ESLINT_ENGINE: Engine = { name: "eslint" };

const PROJECT_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop";

const SLICE_FILE = "packages/web/hone.eslint.mjs";

describe("projectionProblemLine", () => {
  it.each([
    {
      name: "an out-of-date projection",
      problem: { scope: "projection", engine: ESLINT_ENGINE, state: "out-of-date" },
      file: "hone.eslint.mjs",
      line: expect.stringMatching(
        /^eslint out-of-date: hone\.eslint\.mjs\b.*\bhone project\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    },
    {
      name: "an out-of-date slice",
      problem: { scope: "slice", engine: ESLINT_ENGINE, state: "out-of-date" },
      file: SLICE_FILE,
      line: expect.stringMatching(
        /^eslint out-of-date packages\/web\/hone\.eslint\.mjs: .*\bhone project\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    },
    {
      name: "an obsolete projection file",
      problem: { scope: "file", engine: ESLINT_ENGINE, state: "left-over" },
      file: "hone.eslint.ts",
      line: expect.stringMatching(
        /^eslint left-over hone\.eslint\.ts: hone project\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    },
    {
      name: "a missing slice",
      problem: { scope: "slice", engine: ESLINT_ENGINE, state: "missing" },
      file: SLICE_FILE,
      line: expect.stringMatching(
        /^eslint missing packages\/web\/hone\.eslint\.mjs: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    },
    {
      name: "a missing declaration of a slice's type",
      problem: { scope: "slice", engine: ESLINT_ENGINE, state: "missing" },
      file: "packages/web/hone.eslint.d.mts",
      line: expect.stringMatching(
        /^eslint missing packages\/web\/hone\.eslint\.d\.mts: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    },
    {
      name: "a slice with no configuration to load it",
      problem: {
        scope: "slice",
        engine: ESLINT_ENGINE,
        state: "unconfigured",
        cause: { kind: "eslint-config-absent" },
      },
      file: SLICE_FILE,
      line: expect.stringMatching(
        /^eslint unconfigured packages\/web\/hone\.eslint\.mjs: packages\/web\b/u,
      ),
    },
    {
      name: "a slice the configuration does not extend",
      problem: {
        scope: "slice",
        engine: { name: "oxlint" },
        state: "not-included",
        cause: { kind: "oxlint-projection-not-extended" },
      },
      file: "packages/web/hone.oxlint.json",
      line: expect.stringMatching(
        /^oxlint not-included packages\/web\/hone\.oxlint\.json: .*\.\/hone\.oxlint\.json\b.*\bpackages\/web\b/u,
      ),
    },
    {
      name: "a slice whose configuration is not tracked",
      problem: {
        scope: "slice",
        engine: { name: "oxlint" },
        state: "unconfigured",
        cause: { kind: "oxlint-config-untracked" },
      },
      file: "hone.oxlint.json",
      line: expect.stringMatching(
        /^oxlint unconfigured hone\.oxlint\.json: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    },
  ] as const)("prints $name", ({ problem, file, line }) => {
    const problemFile = createRepoPath(file);
    assert(problemFile.outcome === "ok");

    const printed = projectionProblemLine({
      projectCommand: PROJECT_COMMAND,
      problem: { ...problem, file: problemFile.value },
    });

    expect(printed).toEqual(line);
  });

  it("names the typed projection when the repository projects the ts kind and it is out of date", () => {
    const typedFile = createRepoPath("hone.eslint.ts");
    assert(typedFile.outcome === "ok");

    const line = projectionProblemLine({
      projectCommand: PROJECT_COMMAND,
      problem: {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: typedFile.value,
      },
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^eslint out-of-date: hone\.eslint\.ts\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    );
  });
});

describe("projectionMissingLine", () => {
  it("names the engine whose projection is not written and the project command", () => {
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");

    const line = projectionMissingLine({
      unmeasured: {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: projectionFile.value,
      },
      projectCommand: "node /tool/hone.js project --repo /repo",
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^engine-not-run eslint missing: hone\.eslint\.mjs\b.*\bnode \/tool\/hone\.js project --repo \/repo\b/u,
      ),
    );
  });

  it("names the typed projection when the repository projects the ts kind", () => {
    const typedFile = createRepoPath("hone.eslint.ts");
    assert(typedFile.outcome === "ok");

    const line = projectionMissingLine({
      unmeasured: {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: typedFile.value,
      },
      projectCommand: "node /tool/hone.js project --repo /repo",
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^engine-not-run eslint missing: hone\.eslint\.ts\b.*\bnode \/tool\/hone\.js project --repo \/repo\b/u,
      ),
    );
  });
});
