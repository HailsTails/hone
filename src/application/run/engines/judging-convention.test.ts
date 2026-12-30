import { assert, describe, expect, it, vi } from "vitest";

import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createTeamRuleSet } from "../../../domain/rule-set/rule-set-facts.ts";
import {
  DEFAULT_TEST_FILES,
  type FolderTestFileNames,
} from "../../../domain/settings/test-files.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";
import { mapRunsToJudgedRuns } from "./judging-convention.ts";

const EMPTY_RUN: NamedEngineRun = {
  engine: "oxlint",
  coverableKinds: [],
  projection: "none",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  nativeExceptions: [],
  measured: [],
};

const FILE_NAME_HIT = {
  check: "name-off-its-casing#filename-case",
  anchor: { line: 1, column: 0 },
  snippet: "x",
} as const;

describe("mapRunsToJudgedRuns", () => {
  it("names the entry that judged a hit, and leaves a hit no entry judged as it was", () => {
    const paths = { web: "web", inWeb: "web/order-line.ts", inServer: "server/Order_Line.ts" };
    assert(areRepoPaths(paths));
    const judged = { ...FILE_NAME_HIT, file: paths.inWeb, ruleSet: "hone" } as const;
    const unjudged = { ...FILE_NAME_HIT, file: paths.inServer, ruleSet: "hone" } as const;

    const runs = mapRunsToJudgedRuns({
      runs: [{ ...EMPTY_RUN, hits: [judged, unjudged] }],
      checks: [],
      conventions: {
        testFiles: DEFAULT_TEST_FILES,
        casing: [{ folders: [paths.web], files: ["PascalCase"] }],
      },
    });

    expect(runs).toEqual([
      {
        ...EMPTY_RUN,
        hits: [
          { ...judged, judgedBy: { reach: "files", folder: "web", casings: ["PascalCase"] } },
          unjudged,
        ],
      },
    ]);
  });

  it("reuses the same file's casing lookup across engines and skips checks that read none", () => {
    const paths = { web: "web", file: "web/order-line.ts" };
    assert(areRepoPaths(paths));
    const entry = {
      get folders() {
        return [paths.web];
      },
      files: ["PascalCase"],
      identifiers: { constant: ["snake_case"] },
    } as const;
    using folders = vi.spyOn(entry, "folders", "get");
    const input = { checks: [], conventions: { casing: [entry], testFiles: DEFAULT_TEST_FILES } };
    const filename = { ...FILE_NAME_HIT, file: paths.file, ruleSet: "hone" } as const;
    const identifier = { ...filename, check: "name-off-its-casing#naming-convention" } as const;
    const unrelated = { ...filename, check: "class-authoring#class-declaration" } as const;
    const eslint = { ...EMPTY_RUN, engine: "eslint", hits: [filename] } satisfies NamedEngineRun;
    const oxlint = { ...EMPTY_RUN, hits: [identifier] };

    mapRunsToJudgedRuns({ ...input, runs: [eslint] });
    const singleReads = folders.mock.calls.length;
    folders.mockClear();
    mapRunsToJudgedRuns({ ...input, runs: [eslint, oxlint] });
    const repeatedReads = folders.mock.calls.length;
    folders.mockClear();
    mapRunsToJudgedRuns({ ...input, runs: [{ ...eslint, hits: [unrelated] }] });
    const unrelatedReads = folders.mock.calls.length;

    expect(singleReads).toBeGreaterThan(0);
    expect(repeatedReads).toBe(singleReads);
    expect(unrelatedReads).toBe(0);
  });

  it("names no entry on a team's own check, which reads no casing even under a built-in check's address", () => {
    const paths = { file: "web/order-line.ts" };
    assert(areRepoPaths(paths));
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const run = { ...EMPTY_RUN, hits: [{ ...FILE_NAME_HIT, file: paths.file, ruleSet: acme }] };

    const judged = mapRunsToJudgedRuns({
      runs: [run],
      checks: [],
      conventions: {
        testFiles: DEFAULT_TEST_FILES,
        casing: [{ folders: ["."], files: ["PascalCase"] }],
      },
    });

    expect(judged).toEqual([run]);
  });

  it.each([
    { name: "a check scoped to tests", reading: { scope: "tests" } },
    {
      name: "a check that declares it reads the test files",
      reading: { conventions: ["testFiles"] },
    },
  ] as const)("names the test files entry that placed a hit's file for $name", ({ reading }) => {
    const paths = { web: "web", inWeb: "web/order.check.ts", inServer: "server/order.test.ts" };
    assert(areRepoPaths(paths));
    const check = "branch-in-a-test#test-body";
    const hit = { ...FILE_NAME_HIT, check, ruleSet: "hone" } as const;
    const inWeb = { ...hit, file: paths.inWeb };
    const inServer = { ...hit, file: paths.inServer };
    const web: FolderTestFileNames = {
      within: paths.web,
      suffixes: ["check"],
      folders: [],
      integrationSuffixes: [],
    };

    const [run] = mapRunsToJudgedRuns({
      runs: [{ ...EMPTY_RUN, hits: [inWeb, inServer] }],
      checks: [{ address: check, ruleSet: "hone", ...reading }],
      conventions: { casing: [], testFiles: { ...DEFAULT_TEST_FILES, inFolders: [web] } },
    });

    assert(run !== undefined);
    expect(run.hits).toEqual([
      { ...inWeb, judgedBy: { reach: "test-files", names: web } },
      inServer,
    ]);
  });

  it("names no test files entry for a check that reads none, even one that shares its address with a reader", () => {
    const paths = { web: "web", file: "web/order.check.ts" };
    assert(areRepoPaths(paths));
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);
    const run = { ...EMPTY_RUN, hits: [{ ...FILE_NAME_HIT, file: paths.file, ruleSet: acme }] };

    const judged = mapRunsToJudgedRuns({
      runs: [run],
      checks: [
        { address: FILE_NAME_HIT.check, ruleSet: acme },
        { address: FILE_NAME_HIT.check, ruleSet: "hone", scope: "tests" },
      ],
      conventions: {
        casing: [],
        testFiles: {
          ...DEFAULT_TEST_FILES,
          inFolders: [{ ...DEFAULT_TEST_FILES, within: paths.web }],
        },
      },
    });

    expect(judged).toEqual([run]);
  });
});
