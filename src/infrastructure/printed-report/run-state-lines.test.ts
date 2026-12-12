import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  EngineNotRun,
  RunProjectionProblem,
  RunUnmeasured,
} from "../../domain/report/run-report.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { ProjectionMiss } from "../../domain/runner/checks-run-report.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { UnreadConventionKey } from "../../domain/settings/settings-note.ts";
import {
  createAssessmentLine,
  projectionMissingLine,
  projectionProblemLine,
  settingsNoteLine,
  settingsNoteText,
  unmeasuredLine,
} from "./run-state-lines.ts";

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const PROJECT_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop";

const GIT_FAILED: BaseRevisionAvailability = {
  state: "git-failed",
  revision: "origin/main",
  gitMessage: "fatal: bad revision",
};

const PROJECTION_FILE = "hone.eslint.mjs";

const SLICE_FILE = "packages/web/hone.eslint.mjs";

const LEGACY_FOLDER = "packages/legacy";

const NOT_INCLUDED_TEXT =
  "engine-not-run eslint not-included: the eslint configuration leaves the projection out of effect for a file under check; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration";

const NOT_INCLUDED = {
  kind: "engine-not-run",
  engine: ESLINT_ENGINE,
  projection: "not-included",
  recovery: { kind: "include-projection" },
} satisfies Omit<
  Extract<EngineNotRun, { readonly projection: "not-included" }>,
  "file" | "nestedConfigurations"
>;

const ESLINT_SLICE_PROBLEM = {
  scope: "slice",
  engine: ESLINT_ENGINE,
  state: "missing",
} satisfies Omit<
  Extract<
    RunProjectionProblem,
    { readonly scope: "slice"; readonly state: "missing" | "out-of-date" }
  >,
  "file"
>;

const WALKER_SLICE_PROBLEM = {
  scope: "slice",
  engine: WALKER,
  state: "missing",
} satisfies Omit<
  Extract<
    RunProjectionProblem,
    { readonly scope: "slice"; readonly state: "missing" | "out-of-date" }
  >,
  "file"
>;

describe("unmeasuredLine", () => {
  it.each<{ readonly name: string; readonly unmeasured: RunUnmeasured; readonly line: string }>([
    {
      name: "forfeiture with no base revision given",
      unmeasured: { kind: "forfeiture-unmeasured", base: { state: "not-given" } },
      line: 'forfeiture-unmeasured no-base-revision: no base was given, so debt cannot be checked for forfeiture; pass --target with the branch this change lands on, such as origin/main, or set target in hone.config.json, or leave forfeiture to another run with "forfeiture": "elsewhere" in hone.config.json or --forfeiture elsewhere',
    },
    {
      name: "forfeiture when git could not read the base",
      unmeasured: { kind: "forfeiture-unmeasured", base: GIT_FAILED },
      line: 'forfeiture-unmeasured base-git-failed "origin/main": git could not list the files changed since that revision and said "fatal: bad revision"; Hone needs that revision and the history back to where this branch left it, or leave forfeiture to another run with "forfeiture": "elsewhere" in hone.config.json or --forfeiture elsewhere',
    },
    {
      name: "carried records with no base revision given",
      unmeasured: { kind: "import-unmeasured", base: { state: "not-given" } },
      line: 'import-unmeasured no-base-revision: no base was given, so carried records cannot be checked against it; pass --target with the branch this change lands on, such as origin/main, or set target in hone.config.json, or leave forfeiture to another run with "forfeiture": "elsewhere" in hone.config.json or --forfeiture elsewhere',
    },
    {
      name: "carried records when git could not read the base",
      unmeasured: { kind: "import-unmeasured", base: GIT_FAILED },
      line: 'import-unmeasured base-git-failed "origin/main": git could not read hone-records at that revision and said "fatal: bad revision"; Hone needs hone-records as it was at that revision',
    },
  ])("prints $name", ({ unmeasured, line }) => {
    const printed = unmeasuredLine({ projectCommand: PROJECT_COMMAND, unmeasured, problems: [] });

    expect(printed).toBe(line);
  });

  it("names the file of an engine whose projection is not written, and the project command", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const printed = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: projectionFile.value,
      },
      problems: [],
    });

    expect(printed).toBe(
      `engine-not-run eslint missing: hone.eslint.mjs is not written; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    );
  });

  it("tells how to put the projection in effect when an engine's projection is not in effect", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const printed = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile.value, nestedConfigurations: [] },
      problems: [],
    });

    expect(printed).toBe(NOT_INCLUDED_TEXT);
  });

  it.each<{ readonly named: string; readonly judged: ProjectionMiss; readonly line: string }>([
    {
      named: "a rule no file under check configures",
      judged: { reason: "rule-unconfigured", ruleId: "hone/parameter-count" },
      line: "engine-not-run eslint not-included: the eslint configuration leaves the projection out of effect: no file under check has hone/parameter-count configured; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    },
    {
      named: "a recorded file the configuration leaves the rule on in",
      judged: {
        reason: "record-unapplied",
        file: repoPathOf("src/wide.ts"),
        ruleId: "hone/parameter-count",
        setting: "on",
      },
      line: "engine-not-run eslint not-included: the eslint configuration leaves the projection out of effect: src/wide.ts has a record that turns hone/parameter-count off, but the configuration leaves hone/parameter-count on there; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    },
    {
      named: "a recorded file the configuration leaves the rule unconfigured in",
      judged: {
        reason: "record-unapplied",
        file: repoPathOf("src/wide.ts"),
        ruleId: "hone/parameter-count",
        setting: "unconfigured",
      },
      line: "engine-not-run eslint not-included: the eslint configuration leaves the projection out of effect: src/wide.ts has a record that turns hone/parameter-count off, but the configuration leaves hone/parameter-count unconfigured there; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    },
  ])(
    "names $named, as the engine judged, when its projection is not in effect",
    ({ judged, line }) => {
      const projectionFile = createRepoPath(PROJECTION_FILE);
      assert(projectionFile.outcome === "ok");

      const printed = unmeasuredLine({
        projectCommand: PROJECT_COMMAND,
        unmeasured: {
          ...NOT_INCLUDED,
          recovery: { kind: "include-projection", judged },
          file: projectionFile.value,
          nestedConfigurations: [],
        },
        problems: [],
      });

      expect(printed).toBe(line);
    },
  );

  it("names the nested configurations under which an engine's projection is not in effect", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, LEGACY_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, legacyFolder] = paths.value;

    const printed = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile, nestedConfigurations: [legacyFolder] },
      problems: [],
    });

    expect(printed).toBe(
      "engine-not-run eslint not-included: the eslint configuration leaves the projection out of effect for a file under check; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration; packages/legacy hold their own hone.config.json, and nested Hone configurations are not supported yet (https://github.com/HailsTails/hone/issues/72): to govern such a folder from this repository, remove its hone.config.json and keep its records here, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop, which writes its slice",
    );
  });

  it("prints an engine's stated reason its projection is not in effect", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const printed = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: {
        ...NOT_INCLUDED,
        file: projectionFile.value,
        nestedConfigurations: [],
        recovery: {
          kind: "engine-instructions",
          detail: "the engine requires its projected rules last",
        },
      },
      problems: [],
    });

    expect(printed).toBe(
      "engine-not-run eslint not-included: the engine requires its projected rules last",
    );
  });

  it("asks a shallow clone for more history when the base shares no history with HEAD", () => {
    const line = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: {
        kind: "forfeiture-unmeasured",
        base: { state: "without-merge-base", revision: "origin/main" },
      },
      problems: [],
    });

    expect(line).toBe(
      'forfeiture-unmeasured base-without-merge-base "origin/main": that revision shares no history with HEAD in this clone, so debt cannot be checked for forfeiture; a shallow clone needs more history, such as from git fetch --unshallow',
    );
  });

  it("points at the engine's slice problems when projection-problems names any", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, LEGACY_FOLDER, SLICE_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, legacyFolder, sliceFile] = paths.value;

    const line = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile, nestedConfigurations: [legacyFolder] },
      problems: [{ ...ESLINT_SLICE_PROBLEM, file: sliceFile }],
    });

    expect(line).toBe(
      "engine-not-run eslint not-included: the eslint configuration leaves the projection out of effect for a file under check; spread the default export of hone.eslint.mjs, or of a package's own hone.eslint.mjs in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration; the eslint lines under projection-problems name the package slices involved; packages/legacy hold their own hone.config.json, and nested Hone configurations are not supported yet (https://github.com/HailsTails/hone/issues/72): to govern such a folder from this repository, remove its hone.config.json and keep its records here, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop, which writes its slice",
    );
  });

  it("does not point at another engine's slice problems", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, SLICE_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, sliceFile] = paths.value;

    const line = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile, nestedConfigurations: [] },
      problems: [{ ...WALKER_SLICE_PROBLEM, file: sliceFile }],
    });

    expect(line).toBe(NOT_INCLUDED_TEXT);
  });

  it("names the typed projection to spread when the repository projects the ts kind", () => {
    const typedFile = createRepoPath("hone.eslint.ts");
    assert(typedFile.outcome === "ok");

    const line = unmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: typedFile.value, nestedConfigurations: [] },
      problems: [],
    });

    expect(line).toBe(
      "engine-not-run eslint not-included: the eslint configuration leaves the projection out of effect for a file under check; spread the default export of hone.eslint.ts, or of a package's own hone.eslint.ts in that package, last in the configuration that file loads, after every other block (an import placed last without the spread applies nothing), or, where a tool such as sku generates the configuration, last in the configuration the tool takes; a configuration above this repository, such as a monorepo root's, needs basePath on each spread block, set to this repository's folder relative to that configuration",
    );
  });
});

describe("projectionProblemLine", () => {
  it.each([
    {
      name: "an out-of-date projection",
      problem: { scope: "projection", engine: ESLINT_ENGINE, state: "out-of-date" },
      file: "hone.eslint.mjs",
      line: `eslint out-of-date: hone.eslint.mjs differs from what hone project writes now; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    },
    {
      name: "an out-of-date slice",
      problem: { scope: "slice", engine: ESLINT_ENGINE, state: "out-of-date" },
      file: SLICE_FILE,
      line: `eslint out-of-date packages/web/hone.eslint.mjs: that slice differs from what hone project writes now; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    },
    {
      name: "an obsolete projection file",
      problem: { scope: "file", engine: ESLINT_ENGINE, state: "left-over" },
      file: "hone.eslint.ts",
      line: `eslint left-over hone.eslint.ts: hone project no longer writes this file for the selected projection kind; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop to remove it`,
    },
    {
      name: "a missing slice",
      problem: ESLINT_SLICE_PROBLEM,
      file: SLICE_FILE,
      line: `eslint missing packages/web/hone.eslint.mjs: that slice is not written; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    },
    {
      name: "a missing declaration of a slice's type",
      problem: { scope: "slice", engine: ESLINT_ENGINE, state: "missing" },
      file: "packages/web/hone.eslint.d.mts",
      line: `eslint missing packages/web/hone.eslint.d.mts: that slice is not written; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    },
    {
      name: "a slice with no configuration to load it",
      problem: {
        scope: "slice",
        engine: ESLINT_ENGINE,
        state: "unconfigured",
        recovery: { kind: "generate-configuration" },
      },
      file: SLICE_FILE,
      line: "eslint unconfigured packages/web/hone.eslint.mjs: packages/web has no eslint configuration file on disk, so nothing loads that slice; run the tool that generates it (for sku, sku configure) before the check",
    },
    {
      name: "a slice with a supplied reason its projection is not in effect",
      problem: {
        scope: "slice",
        engine: { name: "oxlint" },
        state: "not-included",
        recovery: {
          kind: "engine-instructions",
          detail:
            "extend ./hone.oxlint.json after any configuration that changes the selected rules",
        },
      },
      file: "packages/web/hone.oxlint.json",
      line: "oxlint not-included packages/web/hone.oxlint.json: extend ./hone.oxlint.json after any configuration that changes the selected rules",
    },
    {
      name: "a slice with a supplied reason its configuration is missing",
      problem: {
        scope: "slice",
        engine: { name: "oxlint" },
        state: "unconfigured",
        recovery: {
          kind: "engine-instructions",
          detail: "the repository root has no tracked config",
        },
      },
      file: "hone.oxlint.json",
      line: `oxlint unconfigured hone.oxlint.json: the repository root has no tracked config; regenerate the projection with node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop`,
    },
  ] as const)("prints $name", ({ problem, file, line }) => {
    const problemFile = createRepoPath(file);
    assert(problemFile.outcome === "ok");

    const printed = projectionProblemLine({
      projectCommand: PROJECT_COMMAND,
      problem: { ...problem, file: problemFile.value },
    });

    expect(printed).toBe(line);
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

    expect(line).toBe(
      "eslint out-of-date: hone.eslint.ts differs from what hone project writes now; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes",
    );
  });
});

describe("projectionMissingLine", () => {
  it("names the engine whose projection is not written and the project command", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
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

    expect(line).toBe(
      "engine-not-run eslint missing: hone.eslint.mjs is not written; run node /tool/hone.js project --repo /repo and commit every file it writes",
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

    expect(line).toBe(
      "engine-not-run eslint missing: hone.eslint.ts is not written; run node /tool/hone.js project --repo /repo and commit every file it writes",
    );
  });
});

describe("createAssessmentLine", () => {
  it("names nested folders where the parent projection does not apply", () => {
    const legacyFolder = createRepoPath(LEGACY_FOLDER);
    assert(legacyFolder.outcome === "ok");

    const line = createAssessmentLine({
      partial: {
        concern: "nested-projection",
        engine: ESLINT_ENGINE,
        folders: [legacyFolder.value],
      },
    });

    expect(line).toBe(
      "eslint not-included: the parent projection is out of effect under packages/legacy, where this run found local hone.config.json files",
    );
  });

  it("names the base's missing settings file as the reason debt is left to a later change", () => {
    const line = createAssessmentLine({
      partial: { concern: "forfeiture", assessedBy: "later-change", debts: 73 },
    });

    expect(line).toBe(
      "forfeiture later-change: 73 debt records not checked for forfeiture in this run, because the base revision holds no hone.config.json; a later change whose base holds it checks them",
    );
  });

  it.each([
    {
      debts: 1,
      line: "forfeiture elsewhere: 1 debt record not checked for forfeiture in this run",
    },
    {
      debts: 3,
      line: "forfeiture elsewhere: 3 debt records not checked for forfeiture in this run",
    },
  ])("counts $debts debt records left to another run", ({ debts, line }) => {
    const printed = createAssessmentLine({
      partial: { concern: "forfeiture", assessedBy: "elsewhere", debts },
    });

    expect(printed).toBe(line);
  });

  it.each([
    {
      carried: 1,
      line: "carried standing elsewhere: 1 carried record not checked against the base in this run",
    },
    {
      carried: 4,
      line: "carried standing elsewhere: 4 carried records not checked against the base in this run",
    },
  ])("counts $carried carried records left to a run that has a base", ({ carried, line }) => {
    const printed = createAssessmentLine({
      partial: { concern: "carried-standing", assessedBy: "elsewhere", carried },
    });

    expect(printed).toBe(line);
  });
});

describe("settingsNoteLine", () => {
  it.each<{ readonly key: UnreadConventionKey; readonly line: string }>([
    { key: "generated", line: "generated is declared; no check reads it yet" },
    { key: "layers", line: "layers is declared; no check reads it yet" },
  ])("says $key is declared and read by no check yet", ({ key, line }) => {
    const printed = settingsNoteLine({ note: { kind: "declared-not-read", key } });

    expect(printed).toBe(line);
  });
});

describe("settingsNoteText", () => {
  it.each<{ readonly key: "generated" | "layers"; readonly text: string }>([
    { key: "generated", text: "generated is declared; no check reads it yet" },
    { key: "layers", text: "layers is declared; no check reads it yet" },
  ])("writes $text", ({ key, text }) => {
    const written = settingsNoteText({ note: { kind: "declared-not-read", key } });

    expect(written).toBe(text);
  });
});
