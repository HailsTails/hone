import { assert, describe, expect, it, vi } from "vitest";

import type {
  Check,
  Engine,
  Principle,
  RecordKind,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { DirectoryPort } from "../../ports/file-system/directory-port.ts";
import type { GitPort, GitTreePort } from "../../ports/git-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ExceptionRepository } from "../../ports/records/exception-repository.ts";
import type {
  FoundTreeRecordsSourceOf,
  RecordsSourceOf,
} from "../../ports/records/records-source-of.ts";
import type { RecordsSource } from "../../ports/records/records-source.ts";
import type { LoadFailureDetail } from "../../ports/report/load-failure-detail.ts";
import type { VersionOneCheckInput } from "../record-answers/version-one-check-input.ts";
import {
  FOUND_TREE_REVISION,
  foundTreeCheckReachOf,
  foundTreeRunReachOf,
} from "./found-tree-reach.ts";

const NO_HIDDEN_EFFECTS: Principle = { name: "no-hidden-effects", title: "No hidden effects" };

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = {
  ruleSet: "hone",
  name: "rebinding",
  title: "Rebinding",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOPS_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const TEST_BODY_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const LAYERING_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-13"),
  clause: clauseIdOf("layering"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const LOOP_KEYWORD_TEST_BODY: Check = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
};

const SETTINGS_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [LOOP_KEYWORD, REBINDING],
  clauses: [
    { clause: LOOPS_CLAUSE, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
    {
      clause: TEST_BODY_CLAUSE,
      sight: {
        kind: "symptom-by-form",
        forms: [
          { form: "a-for-loop", symptom: LOOP_KEYWORD },
          { form: "a-let", symptom: REBINDING },
        ],
      },
    },
    { clause: LAYERING_CLAUSE, sight: { kind: "one-symptom", symptom: REBINDING } },
  ],
  checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
  namedBans: [],
};

const REPO_ROOT = absoluteRootOf("/repo");

const PATH: PathPort = {
  join: vi.fn<PathPort["join"]>(),
  joinRepository: vi.fn<PathPort["joinRepository"]>(),
  relative: vi.fn<PathPort["relative"]>(),
  directoryOf: vi.fn<PathPort["directoryOf"]>(),
  repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
  resolve: vi.fn<PathPort["resolve"]>(),
  fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
};

const loadFailureDetail: LoadFailureDetail = () => "the failure in words";

const ENTRY = {
  kind: "authorised-location",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "kept",
} as const;

const EXCEPTIONS_FILE = "discipline-exceptions.json";

const AUTHORISED_DOCUMENT = {
  document: {
    version: 2,
    records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: ENTRY }],
  },
} satisfies Omit<RecordsDocument, "file">;

const TRACKED = "src/a.ts";

const WRITTEN = "hone.eslint.d.mts";

const git = (tracked: RepoPath): GitPort => ({
  trackedPaths: vi
    .fn<GitPort["trackedPaths"]>()
    .mockReturnValue({ outcome: "ok", value: [tracked] }),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  contentInBase: vi.fn<GitPort["contentInBase"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

const fileText = (): VersionOneCheckInput["fileText"] => ({
  read: vi.fn<VersionOneCheckInput["fileText"]["read"]>(),
  exists: vi.fn<VersionOneCheckInput["fileText"]["exists"]>(),
});

const exceptions = (exceptionsFile: RepoPath): ExceptionRepository => ({
  read: vi.fn<ExceptionRepository["read"]>().mockReturnValue({
    outcome: "ok",
    value: [{ place: { layout: "single-file", file: exceptionsFile, index: 0 }, entry: ENTRY }],
  }),
  readAt: vi.fn<ExceptionRepository["readAt"]>(),
  add: vi.fn<ExceptionRepository["add"]>(),
  remove: vi.fn<ExceptionRepository["remove"]>(),
  moveToSplitLayout: vi.fn<ExceptionRepository["moveToSplitLayout"]>(),
});

describe("foundTreeCheckReachOf", () => {
  it("gives a version 1 check the tree the upgrade found as its base revision, git that tracks only what git tracks, and entries at the base", () => {
    const aFile = createRepoPath(TRACKED);
    assert(aFile.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS_FILE);
    assert(exceptionsFile.outcome === "ok");

    const underlyingGit = git(aFile.value);
    const underlyingExceptions = exceptions(exceptionsFile.value);
    const reach = foundTreeCheckReachOf({
      check: {
        git: underlyingGit,
        fileText: fileText(),
        path: PATH,
        exceptionRepository: underlyingExceptions,
      },
      loadFailureDetail,
    });
    expect({
      baseRevision: reach.baseRevision,
      changedSince: reach.git.changedSince({
        baseScope: "merge-base",
        repoRoot: REPO_ROOT,
        baseRevision: FOUND_TREE_REVISION,
      }),
      entriesAtBase: reach.exceptionRepository.readAt({ revision: FOUND_TREE_REVISION }),
      tracked: reach.git.trackedPaths({ repoRoot: REPO_ROOT }),
      askedGit: [
        vi.mocked(underlyingGit.changedSince).mock.calls,
        vi.mocked(underlyingExceptions.readAt).mock.calls,
      ],
    }).toEqual({
      baseRevision: FOUND_TREE_REVISION,
      changedSince: { outcome: "ok", value: [] },
      entriesAtBase: { outcome: "ok", value: [ENTRY] },
      tracked: { outcome: "ok", value: [aFile.value] },
      askedGit: [[], []],
    });
  });
});

const createFoundRecordsSource = (recordsFile: RepoPath): RecordsSource => ({
  read: vi.fn<RecordsSource["read"]>(),
  readAt: vi.fn<RecordsSource["readAt"]>().mockReturnValue({
    outcome: "ok",
    value: { documents: [{ ...AUTHORISED_DOCUMENT, file: recordsFile }], unmapped: [] },
  }),
});

describe("foundTreeRunReachOf", () => {
  it("gives a version 2 run the tree the upgrade found as its base revision, and git that tracks the files the upgrade wrote and not those it removes", () => {
    const writtenFile = createRepoPath(WRITTEN);
    assert(writtenFile.outcome === "ok");
    const aFile = createRepoPath(TRACKED);
    assert(aFile.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS_FILE);
    assert(exceptionsFile.outcome === "ok");

    const reach = foundTreeRunReachOf({
      written: [writtenFile.value],
      removed: [aFile.value],
      recordsSourceOf: vi.fn<RecordsSourceOf>(),
      foundTreeRecordsSourceOf: vi.fn<FoundTreeRecordsSourceOf>(),
      loadFailureDetail,
      command: {
        git: git(aFile.value),
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => exceptions(exceptionsFile.value),
      },
    });

    const given = {
      baseRevision: reach.baseRevision,
      changedSince: reach.git.changedSince({
        baseScope: "merge-base",
        repoRoot: REPO_ROOT,
        baseRevision: FOUND_TREE_REVISION,
      }),
      tracked: reach.git.trackedPaths({ repoRoot: REPO_ROOT }),
    };

    expect(given).toEqual({
      baseRevision: FOUND_TREE_REVISION,
      changedSince: { outcome: "ok", value: [] },
      tracked: { outcome: "ok", value: [writtenFile.value] },
    });
  });

  it("gives a version 2 run records at the base made from the working tree's entries, without asking the records folder", () => {
    const loopKeywordFile = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(loopKeywordFile.outcome === "ok");
    const writtenFile = createRepoPath(WRITTEN);
    assert(writtenFile.outcome === "ok");
    const aFile = createRepoPath(TRACKED);
    assert(aFile.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS_FILE);
    assert(exceptionsFile.outcome === "ok");

    const underlyingSource: RecordsSource = {
      read: vi.fn<RecordsSource["read"]>(),
      readAt: vi.fn<RecordsSource["readAt"]>(),
    };
    const underlyingGit = git(aFile.value);
    const underlyingExceptions = exceptions(exceptionsFile.value);
    const recordsSourceOf = vi.fn<RecordsSourceOf>().mockReturnValue(underlyingSource);
    const foundTreeRecordsSourceOf = vi
      .fn<FoundTreeRecordsSourceOf>()
      .mockReturnValue(() => createFoundRecordsSource(loopKeywordFile.value));
    const reach = foundTreeRunReachOf({
      written: [writtenFile.value],
      removed: [],
      recordsSourceOf,
      foundTreeRecordsSourceOf,
      loadFailureDetail,
      command: {
        git: underlyingGit,
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => underlyingExceptions,
      },
    });

    const recordsAtBase = reach
      .recordsSourceOf({
        fileText: fileText(),
        directory: { list: vi.fn<DirectoryPort["list"]>() },
        git: underlyingGit,
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        repoRoot: REPO_ROOT,
        catalogue: SETTINGS_CATALOGUE,
      })
      .readAt({ revision: FOUND_TREE_REVISION });

    expect(recordsAtBase).toEqual({
      outcome: "ok",
      value: { documents: [{ ...AUTHORISED_DOCUMENT, file: loopKeywordFile.value }], unmapped: [] },
    });
    expect(vi.mocked(underlyingSource.readAt).mock.calls).toEqual([]);
  });

  it("hands the found tree's records source the run's own records source and the working tree's entries, without asking the entries at the base", () => {
    const loopKeywordFile = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(loopKeywordFile.outcome === "ok");
    const writtenFile = createRepoPath(WRITTEN);
    assert(writtenFile.outcome === "ok");
    const aFile = createRepoPath(TRACKED);
    assert(aFile.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS_FILE);
    assert(exceptionsFile.outcome === "ok");

    const underlyingSource: RecordsSource = {
      read: vi.fn<RecordsSource["read"]>(),
      readAt: vi.fn<RecordsSource["readAt"]>(),
    };
    const underlyingGit = git(aFile.value);
    const underlyingExceptions = exceptions(exceptionsFile.value);
    const recordsSourceOf = vi.fn<RecordsSourceOf>().mockReturnValue(underlyingSource);
    const foundTreeRecordsSourceOf = vi
      .fn<FoundTreeRecordsSourceOf>()
      .mockReturnValue(() => createFoundRecordsSource(loopKeywordFile.value));
    const reach = foundTreeRunReachOf({
      written: [writtenFile.value],
      removed: [],
      recordsSourceOf,
      foundTreeRecordsSourceOf,
      loadFailureDetail,
      command: {
        git: underlyingGit,
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => underlyingExceptions,
      },
    });

    reach
      .recordsSourceOf({
        fileText: fileText(),
        directory: { list: vi.fn<DirectoryPort["list"]>() },
        git: underlyingGit,
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        repoRoot: REPO_ROOT,
        catalogue: SETTINGS_CATALOGUE,
      })
      .readAt({ revision: FOUND_TREE_REVISION });

    const [[handed]] = foundTreeRecordsSourceOf.mock.calls;
    const entriesAtBase = handed.exceptionsOf({ repoRoot: REPO_ROOT }).readAt();

    expect({ recordsSourceOf: handed.recordsSourceOf, entriesAtBase }).toEqual({
      recordsSourceOf,
      entriesAtBase: { outcome: "ok", value: [ENTRY] },
    });
    expect(vi.mocked(underlyingExceptions.readAt).mock.calls).toEqual([]);
  });
});
