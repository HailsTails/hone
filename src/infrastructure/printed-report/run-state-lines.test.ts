import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../domain/language-layer/symptom-catalogue.ts";
import type { EngineNotRun, RunProjectionProblem } from "../../domain/report/run-report.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import type { RecordsBaseAvailability } from "../../domain/repository/records-base-availability.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { createTeamRuleSet } from "../../domain/rule-set/rule-set-facts.ts";
import {
  createAssessmentLine,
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

const NOT_INCLUDED = {
  kind: "engine-not-run",
  engine: ESLINT_ENGINE,
  projection: "not-included",
  cause: { kind: "eslint-rule-unconfigured", ruleId: "hone/parameter-count" },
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
  it.each([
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
      name: "vendored changes when git could not read the base",
      unmeasured: { kind: "vendored-changes-unmeasured", base: GIT_FAILED },
      line: /^vendored-changes-unmeasured base-git-failed "origin\/main".*"fatal: bad revision"/u,
    },
    {
      name: "vendored changes when the base shares no history",
      unmeasured: {
        kind: "vendored-changes-unmeasured",
        base: { state: "without-merge-base", revision: "origin/main" },
      },
      line: /^vendored-changes-unmeasured base-without-merge-base "origin\/main"/u,
    },
    {
      name: "carried records when the tree before the upgrade could not be read",
      unmeasured: { kind: "import-unmeasured", base: FOUND_TREE_UNREADABLE },
      line: /^import-unmeasured found-tree-unreadable: .*"file-unreadable discipline-exceptions\.json EACCES", so /u,
    },
  ] as const)("prints $name", ({ unmeasured, line }) => {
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

  it("tells an engine's projection file and why it is not in effect", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const printed = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile.value },
      problems: [],
    });

    expect(printed).toMatch(
      /^engine-not-run eslint not-included: [^\n]*\bhone\/parameter-count\b[^\n]*\bhone\.eslint\.mjs\b[^\n]*$/u,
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
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const sliceFile = createRepoPath(SLICE_FILE);
    assert(sliceFile.outcome === "ok");

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile.value },
      problems: [{ ...ESLINT_SLICE_PROBLEM, file: sliceFile.value }],
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^engine-not-run eslint not-included: .*\bhone\.eslint\.mjs\b.*\beslint\b.*\bprojection-problems\b/u,
      ),
    );
  });

  it("does not point at another engine's slice problems", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const sliceFile = createRepoPath(SLICE_FILE);
    assert(sliceFile.outcome === "ok");

    const line = createUnmeasuredLine({
      projectCommand: PROJECT_COMMAND,
      unmeasured: { ...NOT_INCLUDED, file: projectionFile.value },
      problems: [
        { scope: "slice", engine: { name: "walker" }, state: "missing", file: sliceFile.value },
      ],
    });

    expect(line).toMatch(/^engine-not-run eslint not-included: .*\bhone\.eslint\.mjs\b/u);
    expect(line).not.toMatch(/\bprojection-problems\b/u);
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
        refusal: { kind: "parser-text", parser: "oxlint", text: "Option baseUrl is removed" },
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
        stop: {
          kind: "oxlint-said",
          said: [{ kind: "parser-text", parser: "oxlint", text: "out of memory" }],
        },
        files: 1,
      },
    });

    expect(line).toMatch(/^types-not-read oxlint program-failed: .*"out of memory".*\b1 file$/u);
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

it("names the checks that read vendored folders and had no base to compare them with", () => {
  const line = createAssessmentLine({
    partial: {
      concern: "vendored-changes",
      assessedBy: "elsewhere",
      checks: [
        { name: "first-edit", symptom: { ruleSet: "hone", name: "edit-inside-vendored-code" } },
        { name: "second-edit", symptom: { ruleSet: "hone", name: "edit-inside-vendored-code" } },
      ],
    },
  });

  expect(line).toMatch(
    /^vendored changes elsewhere: 2 checks\b.*edit-inside-vendored-code#first-edit, edit-inside-vendored-code#second-edit;/u,
  );
});

describe("settingsNoteLine", () => {
  it.each([
    { key: "generated", line: /^generated\b./u },
    { key: "layers", line: /^layers\b./u },
    { key: "casing", line: /^casing\b./u },
  ] as const)("names the declared $key", ({ key, line }) => {
    const printed = settingsNoteLine({ note: { kind: "declared-not-read", key } });

    expect(printed).toMatch(line);
  });
});

describe("mapSettingsNoteToText", () => {
  it.each([
    { key: "generated", text: /^generated\b./u },
    { key: "layers", text: /^layers\b./u },
    { key: "casing", text: /^casing\b./u },
  ] as const)("names the declared $key", ({ key, text }) => {
    const written = mapSettingsNoteToText({ note: { kind: "declared-not-read", key } });

    expect(written).toMatch(text);
  });

  it.each(["files", "identifiers"] as const)("names the %s casing no check reads", (reach) => {
    const written = mapSettingsNoteToText({ note: { kind: "casing-not-read", reach } });

    expect(written).toEqual(expect.stringMatching(new RegExp(`^casing\\b.*\\b${reach}\\b`, "u")));
  });

  it("names the setting in its earlier form and the upgrade", () => {
    const written = mapSettingsNoteToText({ note: { kind: "earlier-form", key: "testFiles" } });

    expect(written).toMatch(/^testFiles\b.*\bhone upgrade\b/u);
  });

  it("names the confined entry that cannot name a package", () => {
    const note = { kind: "invalid-confined-package", name: "lodash/" } as const;

    const written = mapSettingsNoteToText({ note });

    expect(written).toMatch(/^confinedOutsideDependencies\b.*"lodash\/"/u);
  });

  it("names the fixtures entry that matches no folder this run checks", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const written = mapSettingsNoteToText({
      note: { kind: "unmatched-fixture", folders: [paths.web], name: "route-brackets" },
    });

    expect(written).toEqual(expect.stringMatching(/^fixtures of web\b.*\broute-brackets\b/u));
  });

  it("names the example, the recipe and the form its check does not declare", () => {
    const note = {
      kind: "example-form-undeclared",
      recipe: "acme/log-once",
      example: "a-banner",
      check: "acme/direct-console#console-calls",
      form: "a-warn-call",
    } as const;

    const written = mapSettingsNoteToText({ note });

    expect(written).toMatch(
      /\ba-banner of acme\/log-once\b.*\ba-warn-call\b.*\bacme\/direct-console#console-calls\b/u,
    );
  });

  it("names the check and its form with no fix, and the field that takes it", () => {
    const note = {
      kind: "form-without-a-fix",
      check: "claimed-type#cast-expressions",
      form: "a-cast-through-unknown",
    } as const;

    const written = mapSettingsNoteToText({ note });

    expect(written).toMatch(
      /^claimed-type#cast-expressions\b.*\ba-cast-through-unknown\b.*\bfixes\b/u,
    );
  });
});
