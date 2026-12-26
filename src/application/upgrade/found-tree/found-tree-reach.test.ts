import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { ListedEntry } from "../../../domain/repository/listed-entry.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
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

const mapLoadFailureToDetail: LoadFailureDetail = () => "the failure in words";

const ENTRY = {
  kind: "authorised-location",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "kept",
} as const;

const EXCEPTIONS = "discipline-exceptions.json";

const AUTHORISED = "hone-records/authorised-locations/loop-keyword.json";

const FOUND_FILE = "disciplines.json";

const TRACKED = "src/a.ts";

const WRITTEN = "hone.eslint.d.mts";

const createAuthorisedDocument = (request: { readonly file: RepoPath }): RecordsDocument => ({
  file: request.file,
  document: {
    version: 2,
    records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: ENTRY }],
  },
});

const createGitPort = (request: { readonly tracked: readonly ListedEntry[] }): GitPort => ({
  trackedEntries: vi
    .fn<GitPort["trackedEntries"]>()
    .mockReturnValue({ outcome: "ok", value: request.tracked }),
  entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

const fileText = (): VersionOneCheckInput["fileText"] => ({
  read: vi.fn<VersionOneCheckInput["fileText"]["read"]>(),
  exists: vi.fn<VersionOneCheckInput["fileText"]["exists"]>(),
});

const createExceptions = (request: { readonly file: RepoPath }): ExceptionRepository => ({
  read: vi.fn<ExceptionRepository["read"]>().mockReturnValue({
    outcome: "ok",
    value: [{ place: { layout: "single-file", file: request.file, index: 0 }, entry: ENTRY }],
  }),
  add: vi.fn<ExceptionRepository["add"]>(),
  remove: vi.fn<ExceptionRepository["remove"]>(),
  moveToSplitLayout: vi.fn<ExceptionRepository["moveToSplitLayout"]>(),
});

describe("createFoundTreeCheckReach", () => {
  it("gives a version 1 check the entries and file texts of the tree the upgrade found, reading the working tree for the base", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS);
    assert(exceptionsFile.outcome === "ok");
    const foundFile = createRepoPath(FOUND_FILE);
    assert(foundFile.outcome === "ok");
    const underlyingExceptions = createExceptions({ file: exceptionsFile.value });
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
      mapLoadFailureToDetail,
    });

    const given = {
      entriesAtBase: reach.exceptions.readAt(),
      textAtBase: reach.foundTree.readText({
        repoRoot: repoRoot.value,
        file: foundFile.value,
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

const createFoundRecordsSource = (request: {
  readonly documents: readonly RecordsDocument[];
}): FoundTreeRecordsSource => ({
  read: vi.fn<FoundTreeRecordsSource["read"]>(),
  readAt: vi
    .fn<FoundTreeRecordsSource["readAt"]>()
    .mockReturnValue({ outcome: "ok", value: { documents: request.documents, unmapped: [] } }),
});

describe("createFoundTreeRunReach", () => {
  it("gives a version 2 run git that tracks the files the upgrade wrote and not those it removes", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const written = createRepoPath(WRITTEN);
    assert(written.outcome === "ok");
    const trackedFile = createRepoPath(TRACKED);
    assert(trackedFile.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS);
    assert(exceptionsFile.outcome === "ok");
    const reach = createFoundTreeRunReach({
      written: [written.value],
      removed: [trackedFile.value],
      recordsSourceOf: vi.fn<RecordsSourceOf>(),
      createFoundTreeRecordsSourceFactory: vi.fn<FoundTreeRecordsSourceOf>(),
      mapLoadFailureToDetail,
      command: {
        git: createGitPort({ tracked: [{ kind: "file", path: trackedFile.value }] }),
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => createExceptions({ file: exceptionsFile.value }),
      },
    });

    const tracked = reach.git.trackedEntries({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({ outcome: "ok", value: [{ kind: "file", path: written.value }] });
  });

  it("gives a version 2 run records at the base made from the working tree's entries, asking not the records folder", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS);
    assert(exceptionsFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED);
    assert(authorisedFile.outcome === "ok");
    const authorisedDocument = createAuthorisedDocument({ file: authorisedFile.value });
    const content = createRuleContent<Check>({ catalogues: [] });
    const underlyingSource: RecordsSource = {
      read: vi.fn<RecordsSource["read"]>(),
      readAt: vi.fn<RecordsSource["readAt"]>(),
    };
    const reach = createFoundTreeRunReach({
      written: [],
      removed: [],
      recordsSourceOf: vi.fn<RecordsSourceOf>().mockReturnValue(underlyingSource),
      createFoundTreeRecordsSourceFactory: vi
        .fn<FoundTreeRecordsSourceOf>()
        .mockReturnValue(() => createFoundRecordsSource({ documents: [authorisedDocument] })),
      mapLoadFailureToDetail,
      command: {
        git: createGitPort({ tracked: [] }),
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => createExceptions({ file: exceptionsFile.value }),
      },
    });

    const recordsAtBase = reach
      .recordsSourceOf({
        fileText: fileText(),
        directory: { list: vi.fn<DirectoryPort["list"]>() },
        git: { textInBase: vi.fn<GitPort["textInBase"]>() },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        path: PATH,
        repoRoot: repoRoot.value,
        installRoot: repoRoot.value,
        content,
      })
      .readAt();
    const askedRecords = vi.mocked(underlyingSource.readAt).mock.calls;

    expect({ recordsAtBase, askedRecords }).toEqual({
      recordsAtBase: { outcome: "ok", value: { documents: [authorisedDocument], unmapped: [] } },
      askedRecords: [],
    });
  });

  it("hands the records source factory the run's records source and the working tree's entries", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS);
    assert(exceptionsFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED);
    assert(authorisedFile.outcome === "ok");
    const recordsSourceOf = vi.fn<RecordsSourceOf>();
    const createFoundTreeRecordsSourceFactory = vi
      .fn<FoundTreeRecordsSourceOf>()
      .mockReturnValue(() =>
        createFoundRecordsSource({
          documents: [createAuthorisedDocument({ file: authorisedFile.value })],
        }),
      );
    createFoundTreeRunReach({
      written: [],
      removed: [],
      recordsSourceOf,
      createFoundTreeRecordsSourceFactory,
      mapLoadFailureToDetail,
      command: {
        git: createGitPort({ tracked: [] }),
        fileText: fileText(),
        path: PATH,
        exceptionRepositoryOf: () => createExceptions({ file: exceptionsFile.value }),
      },
    });
    const handedCall = createFoundTreeRecordsSourceFactory.mock.calls[0];
    assert.isDefined(handedCall);
    const [handed] = handedCall;

    const entriesAtBase = handed.exceptionsOf({ repoRoot: repoRoot.value }).readAt();

    expect({ recordsSourceOf: handed.recordsSourceOf, entriesAtBase }).toEqual({
      recordsSourceOf,
      entriesAtBase: { outcome: "ok", value: [ENTRY] },
    });
  });

  it("gives a version 2 run's records the working tree's file at the joined path as the found tree", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const treeText: VersionOneCheckInput["fileText"] = {
      read: vi.fn<VersionOneCheckInput["fileText"]["read"]>(),
      exists: vi.fn<VersionOneCheckInput["fileText"]["exists"]>().mockReturnValue("absent"),
    };
    const written = createRepoPath(WRITTEN);
    assert(written.outcome === "ok");
    const trackedFile = createRepoPath(TRACKED);
    assert(trackedFile.outcome === "ok");
    const foundFile = createRepoPath(FOUND_FILE);
    assert(foundFile.outcome === "ok");
    const exceptionsFile = createRepoPath(EXCEPTIONS);
    assert(exceptionsFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED);
    assert(authorisedFile.outcome === "ok");
    const createFoundTreeRecordsSourceFactory = vi
      .fn<FoundTreeRecordsSourceOf>()
      .mockReturnValue(() =>
        createFoundRecordsSource({
          documents: [createAuthorisedDocument({ file: authorisedFile.value })],
        }),
      );
    createFoundTreeRunReach({
      written: [written.value],
      removed: [],
      recordsSourceOf: vi.fn<RecordsSourceOf>(),
      createFoundTreeRecordsSourceFactory,
      mapLoadFailureToDetail,
      command: {
        git: createGitPort({ tracked: [{ kind: "file", path: trackedFile.value }] }),
        fileText: treeText,
        path: {
          ...PATH,
          join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/disciplines.json"),
        },
        exceptionRepositoryOf: () => createExceptions({ file: exceptionsFile.value }),
      },
    });
    const handedCall = createFoundTreeRecordsSourceFactory.mock.calls[0];
    assert.isDefined(handedCall);
    const [handed] = handedCall;

    const text = handed.foundTree.readText({
      repoRoot: repoRoot.value,
      file: foundFile.value,
    });

    const askedTree = vi.mocked(treeText.exists).mock.calls;

    expect({ text, askedTree }).toEqual({
      text: { outcome: "ok", value: { presence: "absent-from-tree" } },
      askedTree: [[{ path: "/repo/disciplines.json" }]],
    });
  });
});
