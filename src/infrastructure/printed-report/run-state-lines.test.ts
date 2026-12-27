import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  EngineNotRun,
  RunProjectionProblem,
  RunUnmeasured,
} from "../../domain/report/run-report.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import type { RecordsBaseAvailability } from "../../domain/repository/records-base-availability.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createTeamRuleSet } from "../../domain/rule-set/rule-set-facts.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { UnreadConventionKey } from "../../domain/settings/settings-note.ts";
import {
  createAssessmentLine,
  projectionMissingLine,
  projectionProblemLine,
  settingsNoteLine,
  mapSettingsNoteToText,
  createUnmeasuredLine,
} from "./run-state-lines.ts";

const ESLINT_ENGINE: Engine = { name: "eslint" };

const PROJECT_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop";

const GIT_FAILED: BaseRevisionAvailability = {
  state: "git-failed",
  revision: "origin/main",
  failure: {
    kind: "git-failed",
    command: "git diff",
    fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
  },
};

const FOUND_TREE_UNREADABLE: RecordsBaseAvailability = {
  state: "found-tree-unreadable",
  failure: {
    kind: "found-tree-records-unreadable",
    failure: { kind: "file-unreadable", path: "discipline-exceptions.json", detail: "EACCES" },
  },
};

const PROJECTION_FILE = "hone.eslint.mjs";

const SLICE_FILE = "packages/web/hone.eslint.mjs";

const NOT_INCLUDED_DETAIL = "spread hone.eslint.mjs last";

const NOT_INCLUDED = {
  kind: "engine-not-run",
  engine: ESLINT_ENGINE,
  projection: "not-included",
  recovery: { kind: "engine-instructions", detail: NOT_INCLUDED_DETAIL },
} satisfies Omit<Extract<EngineNotRun, { readonly projection: "not-included" }>, "file">;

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

describe("createUnmeasuredLine", () => {
  it.each<{ readonly name: string; readonly unmeasured: RunUnmeasured; readonly line: RegExp }>([
    {
      name: "forfeiture with no base revision given",
      unmeasured: { kind: "forfeiture-unmeasured", base: { state: "not-given" } },
      line: /^forfeiture-unmeasured no-base-revision\b.*--target\b.*\borigin\/main\b.*\bhone\.config\.json\b.*"forfeiture": "elsewhere".*\bhone\.config\.json\b.*--forfeiture elsewhere\b/u,
    },
    {
      name: "forfeiture when git could not read the base",
      unmeasured: { kind: "forfeiture-unmeasured", base: GIT_FAILED },
      line: /^forfeiture-unmeasured base-git-failed "origin\/main".*"fatal: bad revision".*"forfeiture": "elsewhere".*\bhone\.config\.json\b.*--forfeiture elsewhere\b/u,
    },
    {
      name: "carried records with no base revision given",
      unmeasured: { kind: "import-unmeasured", base: { state: "not-given" } },
      line: /^import-unmeasured no-base-revision\b.*--target\b.*\borigin\/main\b.*\bhone\.config\.json\b.*"forfeiture": "elsewhere".*\bhone\.config\.json\b.*--forfeiture elsewhere\b/u,
    },
    {
      name: "carried records when git could not read the base",
      unmeasured: { kind: "import-unmeasured", base: GIT_FAILED },
      line: /^import-unmeasured base-git-failed "origin\/main".*\bhone-records\b.*"fatal: bad revision".*\bhone-records\b/u,
    },
    {
      name: "carried records when the tree before the upgrade could not be read",
      unmeasured: { kind: "import-unmeasured", base: FOUND_TREE_UNREADABLE },
      line: /^import-unmeasured found-tree-unreadable: .*"file-unreadable discipline-exceptions\.json EACCES", so /u,
    },
  ])("prints $name", ({ unmeasured, line }) => {
    const printed = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured,
      problems: [],
    });

    expect(printed).toMatch(line);
  });

  it("names the file of an engine whose projection is not written, and the project command", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const printed = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: projectionFile.value,
      },
      problems: [],
    });

    expect(printed).toEqual(
      expect.stringMatching(
        /^engine-not-run eslint missing: hone\.eslint\.mjs\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
    );
  });

  it("tells how to put the projection in effect when an engine's projection is not in effect", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const printed = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile.value },
      problems: [],
    });

    expect(printed).toBe("engine-not-run eslint not-included: spread hone.eslint.mjs last");
  });

  it("prints an engine's stated reason its projection is not in effect", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const printed = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: {
        ...NOT_INCLUDED,
        file: projectionFile.value,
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
    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: {
        kind: "forfeiture-unmeasured",
        base: { state: "without-merge-base", revision: "origin/main" },
      },
      problems: [],
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^forfeiture-unmeasured base-without-merge-base "origin\/main".*\bgit fetch --unshallow\b/u,
      ),
    );
  });

  it("points at the engine's slice problems when projection-problems names any", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, SLICE_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, sliceFile] = paths.value;

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile },
      problems: [{ ...ESLINT_SLICE_PROBLEM, file: sliceFile }],
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^engine-not-run eslint not-included: spread hone\.eslint\.mjs last\b.*\beslint\b.*\bprojection-problems\b/u,
      ),
    );
  });

  it("does not point at another engine's slice problems", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, SLICE_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, sliceFile] = paths.value;

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile },
      problems: [{ scope: "slice", engine: { name: "walker" }, state: "missing", file: sliceFile }],
    });

    expect(line).toBe("engine-not-run eslint not-included: spread hone.eslint.mjs last");
  });

  it("points an engine that measured nothing at its projection problems when there are any", () => {
    const sliceFile = createRepoPath(SLICE_FILE);
    assert(sliceFile.outcome === "ok");

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
      problems: [{ ...ESLINT_SLICE_PROBLEM, file: sliceFile.value }],
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^engine-not-run eslint measured-nothing: .*\beslint\b.*\beslint\b.*\bprojection-problems\b/u,
      ),
    );
  });

  it("points an engine that measured nothing at its own configuration when it has no projection problem", () => {
    const sliceFile = createRepoPath(SLICE_FILE);
    assert(sliceFile.outcome === "ok");

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
      problems: [
        { scope: "slice", engine: { name: "walker" }, state: "missing", file: sliceFile.value },
      ],
    });

    expect(line).toEqual(
      expect.stringMatching(/^engine-not-run eslint measured-nothing: .*\beslint\b.*\beslint\b/u),
    );
    expect(line).not.toMatch(/\bprojection-problems\b/u);
  });
});

describe("createUnmeasuredLine, for files whose types were not read", () => {
  it("names the file no tsconfig covers", () => {
    const file = createRepoPath("tools/build.ts");
    assert(file.outcome === "ok");

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      problems: [],
      unmeasured: {
        kind: "types-not-read",
        engine: { name: "oxlint" },
        reason: "no-tsconfig",
        file: file.value,
      },
    });

    expect(line).toMatch(/^types-not-read oxlint no-tsconfig tools\/build\.ts: /u);
  });

  it("names the refused tsconfig, what the type checker said and how many files it left out", () => {
    const tsconfig = createRepoPath("web/tsconfig.json");
    assert(tsconfig.outcome === "ok");

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      problems: [],
      unmeasured: {
        kind: "types-not-read",
        engine: { name: "oxlint" },
        reason: "tsconfig-invalid",
        tsconfig: tsconfig.value,
        detail: "Option baseUrl is removed",
        files: 3,
      },
    });

    expect(line).toMatch(
      /^types-not-read oxlint tsconfig-invalid web\/tsconfig\.json: .*"Option baseUrl is removed".*\b3 files\b/u,
    );
  });

  it("names the tsconfig, a team's check and the options it needs, and how many files it left out", () => {
    const tsconfig = createRepoPath("web/tsconfig.json");
    assert(tsconfig.outcome === "ok");
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      problems: [],
      unmeasured: {
        kind: "types-not-read",
        engine: { name: "oxlint" },
        reason: "options-off",
        check: "condition#one-way",
        ruleSet: acme,
        tsconfig: tsconfig.value,
        options: ["strictNullChecks", "noUncheckedIndexedAccess"],
        files: 3,
      },
    });

    expect(line).toMatch(
      /^types-not-read oxlint options-off web\/tsconfig\.json: acme\/condition#one-way .*\bstrictNullChecks\b.*\bnoUncheckedIndexedAccess\b.*\b3 files\b/u,
    );
  });

  it("names what the type checker said when it stopped and how many files it left out", () => {
    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      problems: [],
      unmeasured: {
        kind: "types-not-read",
        engine: { name: "oxlint" },
        reason: "program-failed",
        detail: "out of memory",
        files: 1,
      },
    });

    expect(line).toMatch(/^types-not-read oxlint program-failed: .*"out of memory".*\b1 file$/u);
  });
});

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
      problem: ESLINT_SLICE_PROBLEM,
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
        recovery: {
          kind: "engine-instructions",
          detail:
            "packages/web has no eslint configuration file on disk, so nothing loads that slice; run the tool that generates it (for sku, sku configure) before the check",
          afterwards: "check",
        },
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
          afterwards: "project",
        },
      },
      file: "hone.oxlint.json",
      line: expect.stringMatching(
        /^oxlint unconfigured hone\.oxlint\.json: the repository root has no tracked config\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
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

describe("createAssessmentLine", () => {
  it("names the base's missing settings file as the reason debt is left to a later change", () => {
    const line = createAssessmentLine({
      partial: { concern: "forfeiture", assessedBy: "later-change", debts: 73 },
    });

    expect(line).toEqual(
      expect.stringMatching(/^forfeiture later-change: 73 debt records\b.*\bhone\.config\.json\b/u),
    );
  });

  it.each([
    {
      debts: 1,
      line: /^forfeiture elsewhere: 1 debt record\b/u,
    },
    {
      debts: 3,
      line: /^forfeiture elsewhere: 3 debt records\b/u,
    },
  ])("counts $debts debt records left to another run", ({ debts, line }) => {
    const printed = createAssessmentLine({
      partial: { concern: "forfeiture", assessedBy: "elsewhere", debts },
    });

    expect(printed).toMatch(line);
  });

  it.each([
    {
      carried: 1,
      line: /^carried standing elsewhere: 1 carried record\b/u,
    },
    {
      carried: 4,
      line: /^carried standing elsewhere: 4 carried records\b/u,
    },
  ])("counts $carried carried records left to a run that has a base", ({ carried, line }) => {
    const printed = createAssessmentLine({
      partial: { concern: "carried-standing", assessedBy: "elsewhere", carried },
    });

    expect(printed).toMatch(line);
  });
});

it("names the typed checks left to another run and the option that left them", () => {
  const line = createAssessmentLine({
    partial: {
      concern: "typed-checks",
      assessedBy: "elsewhere",
      checks: [
        { name: "assigned-any", symptom: { ruleSet: "hone", name: "untyped-value" } },
        {
          name: "floating-promise",
          symptom: { ruleSet: "hone", name: "failure-shaped-as-success" },
        },
      ],
    },
  });

  expect(line).toMatch(
    /^typed-checks elsewhere: 2 checks\b.*untyped-value#assigned-any, failure-shaped-as-success#floating-promise;.*--typed-checks elsewhere/u,
  );
});

describe("settingsNoteLine", () => {
  it.each<{ readonly key: UnreadConventionKey; readonly line: RegExp }>([
    { key: "generated", line: /^generated\b./u },
    { key: "layers", line: /^layers\b./u },
  ])("names the declared $key", ({ key, line }) => {
    const printed = settingsNoteLine({ note: { kind: "declared-not-read", key } });

    expect(printed).toMatch(line);
  });
});

describe("mapSettingsNoteToText", () => {
  it.each<{ readonly key: "generated" | "layers"; readonly text: RegExp }>([
    { key: "generated", text: /^generated\b./u },
    { key: "layers", text: /^layers\b./u },
  ])("names the declared $key", ({ key, text }) => {
    const written = mapSettingsNoteToText({ note: { kind: "declared-not-read", key } });

    expect(written).toMatch(text);
  });

  it("names the confined entry that cannot name a package", () => {
    const note = { kind: "invalid-confined-package", name: "lodash/" } as const;

    const written = mapSettingsNoteToText({ note });

    expect(written).toMatch(/^confinedOutsideDependencies\b.*"lodash\/"/u);
  });

  it("names the fixtures entry that matches no folder this run checks", () => {
    const written = mapSettingsNoteToText({
      note: { kind: "unmatched-fixture", name: "route-brackets" },
    });

    expect(written).toEqual(expect.stringMatching(/^fixtures\b.*\broute-brackets\b/u));
  });
});
