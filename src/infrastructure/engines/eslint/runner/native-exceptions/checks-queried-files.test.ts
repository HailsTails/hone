import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import type { Result } from "../../../../../domain/result.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import { createAnsweredByPlace } from "../../../../../domain/runner/answered-by-place.ts";
import type { AnsweredFile } from "../../../../../domain/runner/checks-run-report.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { SelectedNamedCheck } from "../checks-runner/checks-run-types.ts";
import type { GoverningIgnores } from "../config-roots/governing-config.ts";
import type { RuleState } from "../toolchain/eslint-config-schema.ts";
import type {
  ConfigFileSearch,
  FileReading,
  FileSetting,
  QueryInstance,
} from "../toolchain/eslint-instance.ts";
import {
  createProjectionEffect,
  listProjectionMisses,
  mapProjectionToJudgedMiss,
  readConfiguredFiles,
  createNamedQueryExceptions,
} from "./checks-queried-files.ts";
import type { CheckedFile } from "./checks-rule-effects.ts";

const EXPLICIT_ANY: SelectedNamedCheck = {
  ruleSet: "hone",
  reported: [],
  address: "untyped-value#explicit-any",
  symptom: "untyped-value",
  ruleId: "hone/untyped-value#explicit-any",
  options: [],
};

const A = "src/a.ts";

const B = "src/b.ts";

const A_TEST = "src/a.test.ts";

const B_TEST = "src/b.test.ts";

const ENFORCED: RuleState = { state: "configured", severity: 2, options: [] };

const OFF: RuleState = { state: "configured", severity: 0, options: [] };

const ABSENT: RuleState = { state: "rule-absent" };

const checkedWith = (request: {
  readonly file: CheckedFile["file"];
  readonly state: RuleState;
}): CheckedFile => ({
  file: request.file,
  states: [{ ruleId: EXPLICIT_ANY.ruleId, state: request.state }],
});

const UNTYPED_VALUE_ANSWER = {
  ruleSet: "hone",
  symptom: "untyped-value",
} satisfies Omit<AnsweredFile, "file">;

const REPO = "/repo";

const BROKEN_FIXTURE_FILE = "fixtures/bad/b.ts";

const BROKEN_CONFIG: ConfigFileSearch = {
  kind: "found",
  path: "/repo/fixtures/bad/eslint.config.mjs",
};

const CONFIG_UNLOADABLE: Result<FileSetting, RunnerFailure> = {
  outcome: "failed",
  error: {
    kind: "team-config-unloadable",
    detail: { kind: "parser-text", parser: "eslint", text: "Unexpected token ';'" },
  },
};

const createLocation = (request: {
  readonly governingIgnoreOf: GoverningIgnores;
  readonly repoRoot: AbsolutePath;
}) => ({
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" }),
  repoRoot: request.repoRoot,
  governingIgnoreOf: request.governingIgnoreOf,
  names: { settingsFile: "hone.config.json", projectionFile: "hone.eslint.mjs" },
});

const IGNORES_NOTHING = vi.fn<GoverningIgnores>().mockResolvedValue("not-ignored");

describe("readConfiguredFiles", () => {
  it("splits the files into ignored ones and checked ones with the state of each selected rule", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const paths = { a: A, b: B };
    assert(areRepoPaths(paths));
    const { a, b } = paths;
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [
          a,
          {
            configFile: { kind: "none" },
            setting: { outcome: "ok", value: { ignored: "ignored" } },
          },
        ],
        [
          b,
          {
            configFile: { kind: "found", path: "/repo/src/eslint.config.mjs" },
            setting: {
              outcome: "ok",
              value: {
                ignored: "checked",
                states: [{ ruleId: EXPLICIT_ANY.ruleId, state: ENFORCED }],
              },
            },
          },
        ],
      ]),
    );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [a, b],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf: IGNORES_NOTHING, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "ok",
      value: {
        ignored: [a],
        checked: [
          {
            ...checkedWith({ file: b, state: ENFORCED }),
            configFile: { kind: "found", path: "/repo/src/eslint.config.mjs" },
          },
        ],
      },
    });
    expect(read.mock.calls).toEqual([
      [{ files: ["src/a.ts", "src/b.ts"], ruleIds: ["hone/untyped-value#explicit-any"] }],
    ]);
  });

  it("fails when the query fails", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const aPath = createRepoPath(A);
    assert(aPath.outcome === "ok");
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [
          aPath.value,
          {
            configFile: { kind: "unknown" },
            setting: {
              outcome: "failed",
              error: {
                kind: "team-config-unloadable",
                detail: { kind: "parser-text", parser: "eslint", text: "broken" },
              },
            },
          },
        ],
      ]),
    );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [aPath.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf: IGNORES_NOTHING, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: {
          kind: "file-config-unlocated",
          file: aPath.value,
          thrown: { kind: "parser-text", parser: "eslint", text: "broken" },
        },
      },
    });
  });

  it("reports a file whose broken config sits in a folder the governing config ignores as ignored, the way version 1 does", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const brokenFixtureFile = createRepoPath(BROKEN_FIXTURE_FILE);
    assert(brokenFixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const read = vi
      .fn<QueryInstance["read"]>()
      .mockResolvedValueOnce(
        new Map<RepoPath, FileReading>([
          [brokenFixtureFile.value, { configFile: BROKEN_CONFIG, setting: CONFIG_UNLOADABLE }],
        ]),
      );
    const readConfigFiles = vi
      .fn<QueryInstance["readConfigFiles"]>()
      .mockResolvedValueOnce(
        new Map([[fixtures.value, { kind: "found", path: "/repo/eslint.config.mjs" }]]),
      );
    const location = createLocation({
      governingIgnoreOf: vi.fn<GoverningIgnores>().mockResolvedValue("ignored"),
      repoRoot: repoRoot.value,
    });

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles },
      files: [brokenFixtureFile.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location,
    });

    expect(queried).toEqual({
      outcome: "ok",
      value: { ignored: [brokenFixtureFile.value], checked: [] },
    });
    expect(readConfigFiles.mock.calls).toEqual([[{ folders: ["fixtures/bad", "fixtures"] }]]);
  });

  it("asks about the folders of every broken config, so each file below one is ignored", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const paths = {
      badFile: BROKEN_FIXTURE_FILE,
      badFolder: "fixtures/bad",
      otherFile: "samples/worse/c.ts",
      otherFolder: "samples/worse",
    };
    assert(areRepoPaths(paths));
    const otherConfig: ConfigFileSearch = {
      kind: "found",
      path: "/repo/samples/worse/eslint.config.mjs",
    };
    const rootConfig: ConfigFileSearch = { kind: "found", path: "/repo/eslint.config.mjs" };
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [paths.badFile, { configFile: BROKEN_CONFIG, setting: CONFIG_UNLOADABLE }],
        [paths.otherFile, { configFile: otherConfig, setting: CONFIG_UNLOADABLE }],
      ]),
    );
    const readConfigFiles = vi.fn<QueryInstance["readConfigFiles"]>().mockResolvedValueOnce(
      new Map([
        [paths.badFolder, rootConfig],
        [paths.otherFolder, rootConfig],
      ]),
    );
    const governingIgnoreOf = vi.fn<GoverningIgnores>().mockResolvedValue("ignored");

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles },
      files: [paths.badFile, paths.otherFile],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "ok",
      value: { ignored: ["fixtures/bad/b.ts", "samples/worse/c.ts"], checked: [] },
    });
    expect(readConfigFiles.mock.calls).toEqual([
      [{ folders: ["fixtures/bad", "fixtures", "samples/worse", "samples"] }],
    ]);
  });

  it("fails naming the broken config and how to repair it when the governing config does not ignore its folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const brokenFixtureFile = createRepoPath(BROKEN_FIXTURE_FILE);
    assert(brokenFixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const read = vi
      .fn<QueryInstance["read"]>()
      .mockResolvedValueOnce(
        new Map<RepoPath, FileReading>([
          [brokenFixtureFile.value, { configFile: BROKEN_CONFIG, setting: CONFIG_UNLOADABLE }],
        ]),
      );
    const readConfigFiles = vi
      .fn<QueryInstance["readConfigFiles"]>()
      .mockResolvedValueOnce(
        new Map([[fixtures.value, { kind: "found", path: "/repo/eslint.config.mjs" }]]),
      );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles },
      files: [brokenFixtureFile.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf: IGNORES_NOTHING, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: {
          kind: "folder-config-unloadable",
          file: brokenFixtureFile.value,
          configFile: "fixtures/bad/eslint.config.mjs",
          thrown: { kind: "parser-text", parser: "eslint", text: "Unexpected token ';'" },
          folder: "fixtures/bad",
          settingsFile: "hone.config.json",
        },
      },
    });
  });

  it("fails naming the repository root's config, offering no exclude, when that config does not load", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const aPath = createRepoPath(A);
    assert(aPath.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>();
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [
          aPath.value,
          {
            configFile: { kind: "found", path: "/repo/eslint.config.mjs" },
            setting: CONFIG_UNLOADABLE,
          },
        ],
      ]),
    );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [aPath.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: {
          kind: "file-config-unloadable",
          file: aPath.value,
          configFile: "eslint.config.mjs",
          thrown: { kind: "parser-text", parser: "eslint", text: "Unexpected token ';'" },
        },
      },
    });
    expect(governingIgnoreOf).not.toHaveBeenCalled();
  });

  it("fails naming a config above the repository by its absolute path, offering no exclude", async () => {
    const repoRoot = createAbsoluteRoot("/workspace/repo");
    assert(repoRoot.outcome === "ok");
    const aPath = createRepoPath(A);
    assert(aPath.outcome === "ok");
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [
          aPath.value,
          {
            configFile: { kind: "found", path: "/workspace/eslint.config.mjs" },
            setting: CONFIG_UNLOADABLE,
          },
        ],
      ]),
    );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [aPath.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf: IGNORES_NOTHING, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: {
          kind: "file-config-unloadable",
          file: aPath.value,
          configFile: "/workspace/eslint.config.mjs",
          thrown: { kind: "parser-text", parser: "eslint", text: "Unexpected token ';'" },
        },
      },
    });
  });

  it("fails naming a config on another drive by its absolute path, offering no exclude", async () => {
    const repoRoot = createAbsoluteRoot("C:\\repo");
    assert(repoRoot.outcome === "ok");
    const aPath = createRepoPath(A);
    assert(aPath.outcome === "ok");
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [
          aPath.value,
          {
            configFile: { kind: "found", path: "D:\\eslint.config.mjs" },
            setting: CONFIG_UNLOADABLE,
          },
        ],
      ]),
    );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [aPath.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: {
        path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
        repoRoot: repoRoot.value,
        governingIgnoreOf: IGNORES_NOTHING,
        names: { settingsFile: "hone.config.json", projectionFile: "hone.eslint.mjs" },
      },
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: {
          kind: "file-config-unloadable",
          file: aPath.value,
          configFile: "D:\\eslint.config.mjs",
          thrown: { kind: "parser-text", parser: "eslint", text: "Unexpected token ';'" },
        },
      },
    });
  });

  it("gives back unchanged a plugin conflict the query meets on a file", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const aPath = createRepoPath(A);
    assert(aPath.outcome === "ok");
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [
          aPath.value,
          {
            configFile: { kind: "none" },
            setting: {
              outcome: "failed",
              error: {
                kind: "plugin-conflict",
                detail: {
                  kind: "parser-text",
                  parser: "eslint",
                  text: 'Cannot redefine plugin "hone"',
                },
              },
            },
          },
        ],
      ]),
    );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [aPath.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf: IGNORES_NOTHING, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "plugin-conflict",
        detail: { kind: "parser-text", parser: "eslint", text: 'Cannot redefine plugin "hone"' },
      },
    });
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("gives back unchanged an invalid output the query meets reading a rule's state", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const aPath = createRepoPath(A);
    assert(aPath.outcome === "ok");
    const read = vi.fn<QueryInstance["read"]>().mockResolvedValueOnce(
      new Map<RepoPath, FileReading>([
        [
          aPath.value,
          {
            configFile: { kind: "none" },
            setting: {
              outcome: "failed",
              error: {
                kind: "runner-invalid-output",
                detail: {
                  kind: "case-without-one-verdict",
                  check: "loops#counted",
                  caseName: "class",
                },
              },
            },
          },
        ],
      ]),
    );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [aPath.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: createLocation({ governingIgnoreOf: IGNORES_NOTHING, repoRoot: repoRoot.value }),
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: { kind: "case-without-one-verdict", check: "loops#counted", caseName: "class" },
      },
    });
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("names the configured projection file to spread when no ESLint config applies to a file", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const aPath = createRepoPath(A);
    assert(aPath.outcome === "ok");
    const read = vi
      .fn<QueryInstance["read"]>()
      .mockResolvedValueOnce(
        new Map<RepoPath, FileReading>([
          [aPath.value, { configFile: { kind: "none" }, setting: CONFIG_UNLOADABLE }],
        ]),
      );

    const queried = await readConfiguredFiles({
      query: { read, readConfigFiles: vi.fn<QueryInstance["readConfigFiles"]>() },
      files: [aPath.value],
      ruleIds: [EXPLICIT_ANY.ruleId],
      location: {
        ...createLocation({ governingIgnoreOf: IGNORES_NOTHING, repoRoot: repoRoot.value }),
        names: { settingsFile: "hone.config.json", projectionFile: "hone.eslint.ts" },
      },
    });

    expect(queried).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: { kind: "file-config-missing", file: "src/a.ts", projectionFile: "hone.eslint.ts" },
      },
    });
  });
});

describe("createNamedQueryExceptions", () => {
  it("reports an ignored file as an ignore and a weakened rule as a config override, each naming the check", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const namedQueryExceptions = createNamedQueryExceptions({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: { ignored: [a.value], checked: [checkedWith({ file: b.value, state: OFF })] },
    });

    expect(namedQueryExceptions).toEqual([
      { kind: "ignore", file: a.value, check: "untyped-value#explicit-any" },
      { kind: "config-override", file: b.value, check: "untyped-value#explicit-any" },
    ]);
  });

  it("does not report as an override the off state of a file the records answer", () => {
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const namedQueryExceptions = createNamedQueryExceptions({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: { ignored: [], checked: [checkedWith({ file: b.value, state: OFF })] },
    });

    expect(namedQueryExceptions).toEqual([]);
  });

  it("reports the off state of a file only the answers at other files name", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const namedQueryExceptions = createNamedQueryExceptions({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: {
        ignored: [],
        checked: [
          checkedWith({ file: a.value, state: OFF }),
          checkedWith({ file: b.value, state: OFF }),
        ],
      },
    });

    expect(namedQueryExceptions).toEqual([
      { kind: "config-override", file: a.value, check: "untyped-value#explicit-any" },
    ]);
  });

  it("reports the off state of a team's rule at a file only Hone's records answer under the same symptom name", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const namedQueryExceptions = createNamedQueryExceptions({
      selected: [{ ...EXPLICIT_ANY, ruleSet: { name: team.value } }],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: { ignored: [], checked: [checkedWith({ file: b.value, state: OFF })] },
    });

    expect(namedQueryExceptions).toEqual([
      { kind: "config-override", file: b.value, check: "untyped-value#explicit-any" },
    ]);
  });

  it("reports nothing for a rule enforced at severity 2", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");

    const namedQueryExceptions = createNamedQueryExceptions({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: { ignored: [], checked: [checkedWith({ file: a.value, state: ENFORCED })] },
    });

    expect(namedQueryExceptions).toEqual([]);
  });
  it("reports a test-scoped check's ignore and config override only at test files", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const aTest = createRepoPath(A_TEST);
    assert(aTest.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");
    const bTest = createRepoPath(B_TEST);
    assert(bTest.outcome === "ok");

    const namedQueryExceptions = createNamedQueryExceptions({
      selected: [{ ...EXPLICIT_ANY, scope: "tests" }],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: {
        ignored: [a.value, aTest.value],
        checked: [
          checkedWith({ file: b.value, state: OFF }),
          checkedWith({ file: bTest.value, state: OFF }),
        ],
      },
    });

    expect(namedQueryExceptions).toEqual([
      { kind: "ignore", file: aTest.value, check: "untyped-value#explicit-any" },
      { kind: "config-override", file: bTest.value, check: "untyped-value#explicit-any" },
    ]);
  });
});

describe("createProjectionEffect", () => {
  it("is in effect when every selected rule is configured on a checked file and answered files are off", () => {
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const projectionEffect = createProjectionEffect({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: { ignored: [], checked: [checkedWith({ file: b.value, state: OFF })] },
    });

    expect(projectionEffect).toBe("in-effect");
  });

  it("is in effect when no file is checked, so nothing says the rule is not enabled", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");

    const projectionEffect = createProjectionEffect({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: { ignored: [a.value], checked: [] },
    });

    expect(projectionEffect).toBe("in-effect");
  });

  it("is not in effect when a selected rule is absent from every checked file", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");

    const projectionEffect = createProjectionEffect({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: { ignored: [], checked: [checkedWith({ file: a.value, state: ABSENT })] },
    });

    expect(projectionEffect).toBe("not-in-effect");
  });

  it("is not in effect when an answered file is not turned off", () => {
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const projectionEffect = createProjectionEffect({
      selected: [EXPLICIT_ANY],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: { ignored: [], checked: [checkedWith({ file: b.value, state: ENFORCED })] },
    });

    expect(projectionEffect).toBe("not-in-effect");
  });

  it("is not in effect when a test-scoped rule is configured only on production files", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const aTest = createRepoPath(A_TEST);
    assert(aTest.outcome === "ok");

    const projectionEffect = createProjectionEffect({
      selected: [{ ...EXPLICIT_ANY, scope: "tests" }],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: {
        ignored: [],
        checked: [
          checkedWith({ file: a.value, state: OFF }),
          checkedWith({ file: aTest.value, state: ABSENT }),
        ],
      },
    });

    expect(projectionEffect).toBe("not-in-effect");
  });

  it("is in effect when a test-scoped rule is on at an answered production file it does not reach", () => {
    const b = createRepoPath(B);
    assert(b.outcome === "ok");
    const bTest = createRepoPath(B_TEST);
    assert(bTest.outcome === "ok");

    const projectionEffect = createProjectionEffect({
      selected: [{ ...EXPLICIT_ANY, scope: "tests" }],
      testFiles: DEFAULT_TEST_FILES,
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: {
        ignored: [],
        checked: [
          checkedWith({ file: b.value, state: ENFORCED }),
          checkedWith({ file: bTest.value, state: ENFORCED }),
        ],
      },
    });

    expect(projectionEffect).toBe("in-effect");
  });
});

describe("listProjectionMisses", () => {
  it("names no miss for an answered file outside the checked files", () => {
    const a = createRepoPath(A);
    const b = createRepoPath(B);
    assert(a.outcome === "ok");
    assert(b.outcome === "ok");

    const misses = listProjectionMisses({
      selected: [EXPLICIT_ANY],
      answeredByPlace: createAnsweredByPlace({
        answered: [
          { ...UNTYPED_VALUE_ANSWER, file: a.value },
          { ...UNTYPED_VALUE_ANSWER, file: b.value },
        ],
      }),
      queried: { ignored: [a.value], checked: [checkedWith({ file: b.value, state: OFF })] },
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(misses).toEqual([]);
  });

  it("names the selected rule that no checked file has configured", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");

    const misses = listProjectionMisses({
      selected: [EXPLICIT_ANY],
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: { ignored: [], checked: [checkedWith({ file: a.value, state: ABSENT })] },
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(misses).toEqual([
      { kind: "eslint-rule-unconfigured", ruleId: "hone/untyped-value#explicit-any" },
    ]);
  });

  it("names the answered file and rule the configuration leaves on", () => {
    const a = createRepoPath(A);
    const b = createRepoPath(B);
    assert(a.outcome === "ok");
    assert(b.outcome === "ok");

    const misses = listProjectionMisses({
      selected: [EXPLICIT_ANY],
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: {
        ignored: [],
        checked: [
          checkedWith({ file: a.value, state: ENFORCED }),
          checkedWith({ file: b.value, state: ENFORCED }),
        ],
      },
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(misses).toEqual([
      {
        kind: "eslint-recorded-rule-on",
        recordedFile: "src/b.ts",
        ruleId: "hone/untyped-value#explicit-any",
      },
    ]);
  });

  it("names the answered file whose configuration leaves the rule unconfigured though another file configures it", () => {
    const a = createRepoPath(A);
    const b = createRepoPath(B);
    assert(a.outcome === "ok");
    assert(b.outcome === "ok");

    const misses = listProjectionMisses({
      selected: [EXPLICIT_ANY],
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: {
        ignored: [],
        checked: [
          checkedWith({ file: a.value, state: ENFORCED }),
          checkedWith({ file: b.value, state: ABSENT }),
        ],
      },
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(misses).toEqual([
      {
        kind: "eslint-recorded-rule-unconfigured",
        recordedFile: "src/b.ts",
        ruleId: "hone/untyped-value#explicit-any",
      },
    ]);
  });
});

const NON_NULL_ASSERTIONS: SelectedNamedCheck = {
  ruleSet: "hone",
  reported: [],
  address: "claimed-type#non-null-assertions",
  symptom: "claimed-type",
  ruleId: "hone/claimed-type#non-null-assertions",
  options: [],
};

describe("a projection that misses twice", () => {
  it("lists the unconfigured rule before the unapplied record", () => {
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const misses = listProjectionMisses({
      selected: [EXPLICIT_ANY, NON_NULL_ASSERTIONS],
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: {
        ignored: [],
        checked: [
          {
            file: b.value,
            states: [
              { ruleId: "hone/untyped-value#explicit-any", state: ENFORCED },
              { ruleId: "hone/claimed-type#non-null-assertions", state: ABSENT },
            ],
          },
        ],
      },
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(misses).toEqual([
      { kind: "eslint-rule-unconfigured", ruleId: "hone/claimed-type#non-null-assertions" },
      {
        kind: "eslint-recorded-rule-on",
        recordedFile: "src/b.ts",
        ruleId: "hone/untyped-value#explicit-any",
      },
    ]);
  });

  it("judges the first miss", () => {
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const judged = mapProjectionToJudgedMiss({
      selected: [EXPLICIT_ANY, NON_NULL_ASSERTIONS],
      answeredByPlace: createAnsweredByPlace({
        answered: [{ ...UNTYPED_VALUE_ANSWER, file: b.value }],
      }),
      queried: {
        ignored: [],
        checked: [
          {
            file: b.value,
            states: [
              { ruleId: "hone/untyped-value#explicit-any", state: ENFORCED },
              { ruleId: "hone/claimed-type#non-null-assertions", state: ABSENT },
            ],
          },
        ],
      },
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(judged).toEqual({
      kind: "eslint-rule-unconfigured",
      ruleId: "hone/claimed-type#non-null-assertions",
    });
  });

  it("judges no miss when the projection is in effect", () => {
    const b = createRepoPath(B);
    assert(b.outcome === "ok");

    const judged = mapProjectionToJudgedMiss({
      selected: [EXPLICIT_ANY],
      answeredByPlace: createAnsweredByPlace({ answered: [] }),
      queried: { ignored: [], checked: [checkedWith({ file: b.value, state: ENFORCED })] },
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(judged).toBeUndefined();
  });
});
