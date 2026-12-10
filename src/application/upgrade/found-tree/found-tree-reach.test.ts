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
import type { PlacedEntry } from "../../../domain/records/discipline-exceptions/exception-entry.ts";
import type { RecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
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
import type { FoundTreeRecordsSource, RecordsSource } from "../../ports/records/records-source.ts";
import type { LoadFailureDetail } from "../../ports/report/load-failure-detail.ts";
import type { VersionOneCheckInput } from "../record-answers/version-one-check-input.ts";
import { createFoundTreeCheckReach, createFoundTreeRunReach } from "./found-tree-reach.ts";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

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

const REPO_ROOT = "/repo";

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

const PLACED: PlacedEntry = {
  place: { layout: "single-file", file: repoPathOf("discipline-exceptions.json"), index: 0 },
  entry: ENTRY,
};

const AUTHORISED_DOCUMENT: RecordsDocument = {
  file: repoPathOf("hone-records/authorised-locations/loop-keyword.json"),
  document: {
    version: 2,
    records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: ENTRY }],
  },
};

const TRACKED = repoPathOf("src/a.ts");

const WRITTEN = repoPathOf("hone.eslint.d.mts");

const createGitPort = (): GitPort => ({
  trackedPaths: vi
    .fn<GitPort["trackedPaths"]>()
    .mockReturnValue({ outcome: "ok", value: [TRACKED] }),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

const fileText = (): VersionOneCheckInput["fileText"] => ({
  read: vi.fn<VersionOneCheckInput["fileText"]["read"]>(),
  exists: vi.fn<VersionOneCheckInput["fileText"]["exists"]>(),
});

const createExceptions = (): ExceptionRepository => ({
  read: vi.fn<ExceptionRepository["read"]>().mockReturnValue({ outcome: "ok", value: [PLACED] }),
  add: vi.fn<ExceptionRepository["add"]>(),
  remove: vi.fn<ExceptionRepository["remove"]>(),
  moveToSplitLayout: vi.fn<ExceptionRepository["moveToSplitLayout"]>(),
});

describe("createFoundTreeCheckReach", () => {
  it("gives a version 1 check the entries and file texts of the tree the upgrade found, reading the working tree for the base", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const underlyingExceptions = createExceptions();
    const treeText: VersionOneCheckInput["fileText"] = {
      read: vi.fn<VersionOneCheckInput["fileText"]["read"]>(),
      exists: vi.fn<VersionOneCheckInput["fileText"]["exists"]>().mockReturnValue("absent"),
    };
    const reach = createFoundTreeCheckReach({
      check: {
        fileText: treeText,
        path: {
          ...PATH,
          join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/disciplines.json"),
        },
        exceptionRepository: underlyingExceptions,
      },
      loadFailureDetail,
    });

    const given = {
      entriesAtBase: reach.exceptions.readAt(),
      textAtBase: reach.foundTree.readText({
        repoRoot: repoRoot.value,
        file: repoPathOf("disciplines.json"),
      }),
      askedTree: vi.mocked(treeText.exists).mock.calls,
    };

    expect(given).toEqual({
      entriesAtBase: { outcome: "ok", value: [ENTRY] },
      textAtBase: { outcome: "ok", value: { presence: "absent-from-tree" } },
      askedTree: [[{ path: "/repo/disciplines.json" }]],
    });
  });
});

const FOUND_RECORDS_SOURCE: FoundTreeRecordsSource = {
  read: vi.fn<FoundTreeRecordsSource["read"]>(),
  readAt: vi
    .fn<FoundTreeRecordsSource["readAt"]>()
    .mockReturnValue({ outcome: "ok", value: { documents: [AUTHORISED_DOCUMENT], unmapped: [] } }),
};

describe("createFoundTreeRunReach", () => {
  it("gives a version 2 run git that tracks the files the upgrade wrote and not those it removes", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const reach = createFoundTreeRunReach({
      written: [WRITTEN],
      removed: [TRACKED],
      recordsSourceOf: vi.fn<RecordsSourceOf>(),
      createFoundTreeRecordsSourceFactory: vi.fn<FoundTreeRecordsSourceOf>(),
      loadFailureDetail,
      command: {
        git: createGitPort(),
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => createExceptions(),
      },
    });

    const tracked = reach.git.trackedPaths({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({ outcome: "ok", value: [WRITTEN] });
  });

  it("gives a version 2 run records at the base made from the working tree's entries, asking neither the records folder nor the entries at the base", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const underlyingSource: RecordsSource = {
      read: vi.fn<RecordsSource["read"]>(),
      readAt: vi.fn<RecordsSource["readAt"]>(),
    };
    const underlyingExceptions = createExceptions();
    const recordsSourceOf = vi.fn<RecordsSourceOf>().mockReturnValue(underlyingSource);
    const createFoundTreeRecordsSourceFactory = vi
      .fn<FoundTreeRecordsSourceOf>()
      .mockReturnValue(() => FOUND_RECORDS_SOURCE);
    const reach = createFoundTreeRunReach({
      written: [WRITTEN],
      removed: [],
      recordsSourceOf,
      createFoundTreeRecordsSourceFactory,
      loadFailureDetail,
      command: {
        git: createGitPort(),
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => underlyingExceptions,
      },
    });

    const recordsAtBase = reach
      .recordsSourceOf({
        fileText: fileText(),
        directory: { list: vi.fn<DirectoryPort["list"]>() },
        git: { textInBase: vi.fn<GitPort["textInBase"]>() },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        repoRoot: repoRoot.value,
        catalogue: SETTINGS_CATALOGUE,
      })
      .readAt();

    const [[handed]] = createFoundTreeRecordsSourceFactory.mock.calls;

    const entriesAtBase = handed.exceptionsOf({ repoRoot: repoRoot.value }).readAt();

    expect({
      recordsAtBase,
      handedOver: { recordsSourceOf: handed.recordsSourceOf, entriesAtBase },
      askedRecords: vi.mocked(underlyingSource.readAt).mock.calls,
    }).toEqual({
      recordsAtBase: { outcome: "ok", value: { documents: [AUTHORISED_DOCUMENT], unmapped: [] } },
      handedOver: { recordsSourceOf, entriesAtBase: { outcome: "ok", value: [ENTRY] } },
      askedRecords: [],
    });
  });

  it("gives a version 2 run's records the working tree's file at the joined path as the found tree", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const treeText: VersionOneCheckInput["fileText"] = {
      read: vi.fn<VersionOneCheckInput["fileText"]["read"]>(),
      exists: vi.fn<VersionOneCheckInput["fileText"]["exists"]>().mockReturnValue("absent"),
    };
    const createFoundTreeRecordsSourceFactory = vi
      .fn<FoundTreeRecordsSourceOf>()
      .mockReturnValue(() => FOUND_RECORDS_SOURCE);
    createFoundTreeRunReach({
      written: [WRITTEN],
      removed: [],
      recordsSourceOf: vi.fn<RecordsSourceOf>(),
      createFoundTreeRecordsSourceFactory,
      loadFailureDetail,
      command: {
        git: createGitPort(),
        fileText: treeText,
        path: {
          ...PATH,
          join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/disciplines.json"),
        },
        exceptionRepositoryOf: () => createExceptions(),
      },
    });
    const [[handed]] = createFoundTreeRecordsSourceFactory.mock.calls;

    const text = handed.foundTree.readText({
      repoRoot: repoRoot.value,
      file: repoPathOf("disciplines.json"),
    });

    expect({ text, askedTree: vi.mocked(treeText.exists).mock.calls }).toEqual({
      text: { outcome: "ok", value: { presence: "absent-from-tree" } },
      askedTree: [[{ path: "/repo/disciplines.json" }]],
    });
  });
});
