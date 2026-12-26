import { assert, describe, expect, it, vi } from "vitest";

import type { Rule, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  PlacedRecord,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { BaseComparability, ChangesSinceBase } from "../../ports/base-reads.ts";
import { createTouchedSet } from "./touched-set-of.ts";

const FILE_A = "src/a.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const DECLARED_NOT_ASSERTED: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides", title: "One place decides" },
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
        ruleSet: TOOL_RULE_SET,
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

const createDebt = (request: {
  readonly recordsFile: RepoPath;
  readonly file: RepoPath;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: WHOLE_SYMPTOM,
    file: request.file,
    holding: { held: "stated" },
  },
});

describe("createTouchedSet", () => {
  it("leaves the touched set to another run when forfeiture is assessed elsewhere, measuring no changes", () => {
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const recordsFile = createRepoPath(DEBT_FILE);
    assert(recordsFile.outcome === "ok");
    const debt = createDebt({ recordsFile: recordsFile.value, file: file.value });
    const changes = vi.fn<() => ChangesSinceBase>();

    const touched = createTouchedSet({
      scope: { forfeiture: "elsewhere" },
      records: [debt],
      changes,
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect({ touched, changes: changes.mock.calls }).toEqual({
      touched: { measured: "elsewhere" },
      changes: [],
    });
  });

  it("measures the files changed since the base when records hold debt", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const recordsFile = createRepoPath(DEBT_FILE);
    assert(recordsFile.outcome === "ok");
    const debt = createDebt({ recordsFile: recordsFile.value, file: file.value });

    const touched = createTouchedSet({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records: [debt],
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([file.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([FILE_A]) });
  });

  it("says no base was given when records hold debt and none was passed", () => {
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const recordsFile = createRepoPath(DEBT_FILE);
    assert(recordsFile.outcome === "ok");
    const debt = createDebt({ recordsFile: recordsFile.value, file: file.value });

    const touched = createTouchedSet({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records: [debt],
      changes: vi
        .fn<() => ChangesSinceBase>()
        .mockReturnValue({ measured: "no", base: { state: "not-given" } }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("touches nothing, measuring no changes, when no record is debt", () => {
    const changes = vi.fn<() => ChangesSinceBase>();

    const touched = createTouchedSet({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records: [],
      changes,
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect({ touched, changes: changes.mock.calls }).toEqual({
      touched: { measured: "yes", paths: new Set() },
      changes: [],
    });
  });

  it("touches nothing, measuring no changes, when the only records are a deviation", () => {
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const recordsFile = createRepoPath(DEBT_FILE);
    assert(recordsFile.outcome === "ok");
    const deviation: PlacedRecord = {
      place: { file: recordsFile.value, index: 0 },
      record: {
        kind: "deviation",
        recipe: { ruleSet: TOOL_RULE_SET, name: "gives-a-value-its-type" },
        file: file.value,
        reasonFails: "a",
        evidence: "b",
        ruleHolds: "c",
      },
    };
    const changes = vi.fn<() => ChangesSinceBase>();

    const touched = createTouchedSet({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records: [deviation],
      changes,
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect({ touched, changes: changes.mock.calls }).toEqual({
      touched: { measured: "yes", paths: new Set() },
      changes: [],
    });
  });

  it("measures the changed files even when no record is debt, for a command that records debt", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");

    const touched = createTouchedSet({
      scope: { forfeiture: "this-run", measuring: "always" },
      records: [],
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([file.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([FILE_A]) });
  });

  it("pins the landing for the landing comparison even with an empty ledger", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");

    const touched = createTouchedSet({
      scope: { forfeiture: "no-new-findings" },
      records: [],
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([file.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi.fn<() => BaseComparability>().mockReturnValue({ comparable: "yes" }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({
      measured: "pinned-ancestor",
      paths: new Set([FILE_A]),
      landingRevision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
    });
  });

  it("is left to a later change when records hold debt and the base holds no hone.config.json", () => {
    const landingRevisionCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(landingRevisionCommit.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const recordsFile = createRepoPath(DEBT_FILE);
    assert(recordsFile.outcome === "ok");
    const debt = createDebt({ recordsFile: recordsFile.value, file: file.value });

    const touched = createTouchedSet({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records: [debt],
      changes: vi.fn<() => ChangesSinceBase>().mockReturnValue({
        measured: "yes",
        paths: new Set([file.value]),
        landingRevision: landingRevisionCommit.value,
      }),
      comparability: vi
        .fn<() => BaseComparability>()
        .mockReturnValue({ comparable: "no", touched: { measured: "later-change" } }),
      renamed: { measured: "yes", renamed: new Map() },
    });

    expect(touched).toEqual({ measured: "later-change" });
  });
});
