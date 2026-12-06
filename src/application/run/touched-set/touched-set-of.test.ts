import { assert, describe, expect, it, vi } from "vitest";

import type { Rule, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { Debt, SymptomReach } from "../../../domain/records/hone-records/hone-record.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { touchedSetOf } from "./touched-set-of.ts";

const REPO = absoluteRootOf("/repo");

const FILE_A = "src/a.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const DECLARED_NOT_ASSERTED: Rule = {
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: { name: "one-place-decides", title: "One place decides" },
  standing: "accepted",
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: {
        name: "gives-a-value-its-type",
        title: "Gives a value its type",
        standing: "accepted",
        owes: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
      },
      situation: "or needs it narrower",
      points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [
    {
      situation: "a schema proves the type",
      kind: {
        name: "authorised-location",
        title: "Authorised location",
        phrase: "an authorised location",
        todaysFormat: "authorised-location",
      },
      binds: [],
    },
  ],
};

const RECORDS_FILE = "hone-records/debt/claimed-type.json";

const DEBT = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const gitChanging = (request: {
  readonly files: readonly RepoPath[];
}): Pick<GitPort, "changedSince"> => ({
  changedSince: vi
    .fn<GitPort["changedSince"]>()
    .mockReturnValue({ outcome: "ok", value: request.files }),
});

describe("touchedSetOf", () => {
  it("leaves the touched set to another run when forfeiture is assessed elsewhere, without asking git", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");

    const git = gitChanging({ files: [fileA.value] });
    const touchedSet = touchedSetOf({
      scope: { baseScope: "elsewhere" },
      records: [
        { place: { file: recordsFile.value, index: 0 }, record: { ...DEBT, file: fileA.value } },
      ],
      repoRoot: REPO,
      baseRevision: "origin/main",
      git,
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSet).toEqual({ measured: "elsewhere" });
    expect(vi.mocked(git.changedSince).mock.calls).toEqual([]);
  });

  it("measures the files changed since the base revision when records hold debt", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");

    const touchedSet = touchedSetOf({
      scope: { baseScope: "merge-base", measuring: "when-debt-held" },
      records: [
        { place: { file: recordsFile.value, index: 0 }, record: { ...DEBT, file: fileA.value } },
      ],
      repoRoot: REPO,
      baseRevision: "origin/main",
      git: gitChanging({ files: [fileA.value] }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSet).toEqual({ measured: "yes", paths: new Set([fileA.value]) });
  });

  it("says no base revision was given when records hold debt and none was passed", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const touchedSet = touchedSetOf({
      scope: { baseScope: "merge-base", measuring: "when-debt-held" },
      records: [
        { place: { file: recordsFile.value, index: 0 }, record: { ...DEBT, file: fileA.value } },
      ],
      repoRoot: REPO,
      baseRevision: undefined,
      git: gitChanging({ files: [] }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSet).toEqual({
      measured: "no",
      base: { state: "not-given" },
    });
  });

  it("touches nothing, without asking git, when no record is debt", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const git = gitChanging({ files: [fileA.value] });
    const touchedSet = touchedSetOf({
      scope: { baseScope: "merge-base", measuring: "when-debt-held" },
      records: [],
      repoRoot: REPO,
      baseRevision: "origin/main",
      git,
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSet).toEqual({ measured: "yes", paths: new Set() });
    expect(vi.mocked(git.changedSince).mock.calls).toEqual([]);
  });

  it("measures the changed files even when no record is debt, for a command that records debt", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const touchedSet = touchedSetOf({
      scope: { baseScope: "merge-base", measuring: "always" },
      records: [],
      repoRoot: REPO,
      baseRevision: "origin/main",
      git: gitChanging({ files: [fileA.value] }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSet).toEqual({ measured: "yes", paths: new Set([fileA.value]) });
  });

  it("still leaves the touched set to another run, without asking git, for a command that records debt", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const git = gitChanging({ files: [fileA.value] });
    const touchedSet = touchedSetOf({
      scope: { baseScope: "elsewhere" },
      records: [],
      repoRoot: REPO,
      baseRevision: "origin/main",
      git,
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touchedSet).toEqual({ measured: "elsewhere" });
    expect(vi.mocked(git.changedSince).mock.calls).toEqual([]);
  });
});

it("requires a pinned ancestor for the landing comparison even with an empty ledger", () => {
  const fileA = createRepoPath(FILE_A);
  assert(fileA.outcome === "ok");

  const git = gitChanging({ files: [fileA.value] });

  const touched = touchedSetOf({
    scope: { baseScope: "pinned-ancestor" },
    records: [],
    repoRoot: REPO,
    baseRevision: "pinned",
    git,
    renamed: { measured: "yes", renamed: new Map() },
  });

  expect(git.changedSince).toHaveBeenCalledExactlyOnceWith({
    repoRoot: REPO,
    baseRevision: "pinned",
    baseScope: "pinned-ancestor",
  });
  expect(touched).toEqual({
    measured: "pinned-ancestor",
    paths: new Set([fileA.value]),
    landingRevision: "pinned",
  });
});
