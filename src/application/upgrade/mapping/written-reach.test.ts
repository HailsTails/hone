import { assert, describe, expect, it } from "vitest";

import type { CheckAddress } from "../../../domain/language-layer/symptom-catalogue.ts";
import { createClauseChecks } from "../../../domain/records/upgrade/clause-checks.ts";
import type {
  RecordInput,
  WrittenRecord,
} from "../../../domain/records/upgrade/records-mapping.ts";
import type { VersionOneClause } from "../../../domain/records/upgrade/version-one-clauses.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { reachBeyondEntriesOf } from "./written-reach.ts";

const SETTINGS_ADDRESSES = ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const;

const LOOPS_CHECK: CheckAddress = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
};

const TEST_BODY_CHECK: CheckAddress = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
};

const DEBT: WrittenRecord = {
  answers: "loop-keyword#loops",
  file: "src/a.ts",
  note: "legacy loop",
};

describe("reachBeyondEntriesOf", () => {
  it("finds no record beyond the entries when each sits at a check of one entry's clause and file", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauses: readonly VersionOneClause[] = [
      { clause: loops, sight: { kind: "sees-no-symptom" }, checks: [LOOPS_CHECK] },
      { clause: testBody, sight: { kind: "sees-no-symptom" }, checks: [TEST_BODY_CHECK] },
    ];
    const clauseChecks = createClauseChecks({
      clauses,
      checks: [LOOPS_CHECK, TEST_BODY_CHECK],
    });
    const inputs: readonly RecordInput[] = [
      {
        kind: "file-carve-out",
        record: {
          kind: "file-carve-out",
          clause: loops,
          mechanism: "walker",
          file: file.value,
          reason: "legacy loop",
        },
        entry: { kind: "file-carve-out" },
        answer: { credit: "findings", checks: [LOOPS_CHECK] },
      },
      {
        kind: "authorised-location",
        record: { clause: testBody, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = reachBeyondEntriesOf({
      clauseChecks,
      written: [
        DEBT,
        {
          answers: "rebinding#test-body",
          file: "src/a.ts",
          carried: { kind: "authorised-location" },
        },
      ],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([]);
  });

  it("names a whole-symptom record, which reaches every check of the symptom", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops] = addresses.value;
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks = createClauseChecks({
      clauses: [{ clause: loops, sight: { kind: "sees-no-symptom" }, checks: [LOOPS_CHECK] }],
      checks: [LOOPS_CHECK],
    });
    const inputs: readonly RecordInput[] = [
      {
        kind: "authorised-location",
        record: { clause: loops, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = reachBeyondEntriesOf({
      clauseChecks,
      written: [{ answers: "loop-keyword", file: "src/a.ts", note: "x" }],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword", file: "src/a.ts" }]);
  });

  it("names a record at a file no entry holds", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops] = addresses.value;
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks = createClauseChecks({
      clauses: [{ clause: loops, sight: { kind: "sees-no-symptom" }, checks: [LOOPS_CHECK] }],
      checks: [LOOPS_CHECK],
    });
    const inputs: readonly RecordInput[] = [
      {
        kind: "authorised-location",
        record: { clause: loops, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = reachBeyondEntriesOf({
      clauseChecks,
      written: [{ ...DEBT, file: "src/b.ts" }],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#loops", file: "src/b.ts" }]);
  });

  it("names a record at a check of a clause no entry holds at that file", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks = createClauseChecks({
      clauses: [
        { clause: loops, sight: { kind: "sees-no-symptom" }, checks: [LOOPS_CHECK] },
        { clause: testBody, sight: { kind: "sees-no-symptom" }, checks: [TEST_BODY_CHECK] },
      ],
      checks: [LOOPS_CHECK, TEST_BODY_CHECK],
    });
    const inputs: readonly RecordInput[] = [
      {
        kind: "authorised-location",
        record: { clause: loops, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = reachBeyondEntriesOf({
      clauseChecks,
      written: [{ answers: "rebinding#test-body", file: "src/a.ts", note: "x" }],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "rebinding#test-body", file: "src/a.ts" }]);
  });

  it("names a record at a check the catalogue does not hold", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops] = addresses.value;
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks = createClauseChecks({
      clauses: [{ clause: loops, sight: { kind: "sees-no-symptom" }, checks: [LOOPS_CHECK] }],
      checks: [LOOPS_CHECK],
    });
    const inputs: readonly RecordInput[] = [
      {
        kind: "authorised-location",
        record: { clause: loops, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = reachBeyondEntriesOf({
      clauseChecks,
      written: [{ answers: "loop-keyword#unknown", file: "src/a.ts", note: "x" }],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#unknown", file: "src/a.ts" }]);
  });

  it("holds a record within a team's entry when Hone holds a check of the same address on another clause", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops] = addresses.value;
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const acmeLoopsClause = { ...loops, ruleSet: acme };
    const acmeLoopsCheck: CheckAddress = {
      name: "loops",
      symptom: { ruleSet: acme, name: "loop-keyword" },
    };
    const clauseChecks = createClauseChecks({
      clauses: [
        { clause: loops, sight: { kind: "sees-no-symptom" }, checks: [LOOPS_CHECK] },
        {
          clause: acmeLoopsClause,
          sight: { kind: "sees-no-symptom" },
          checks: [acmeLoopsCheck],
        },
      ],
      checks: [LOOPS_CHECK, acmeLoopsCheck],
    });
    const inputs: readonly RecordInput[] = [
      {
        kind: "file-carve-out",
        record: {
          kind: "file-carve-out",
          clause: acmeLoopsClause,
          mechanism: "walker",
          file: file.value,
          reason: "legacy loop",
        },
        entry: { kind: "file-carve-out" },
        answer: { credit: "findings", checks: [acmeLoopsCheck] },
      },
    ];

    const beyond = reachBeyondEntriesOf({ clauseChecks, written: [DEBT], inputs });

    expect(beyond).toEqual([]);
  });

  it("names every record when no entry was held", () => {
    const clauseChecks = createClauseChecks({ clauses: [], checks: [] });

    const reachBeyondEntries = reachBeyondEntriesOf({
      clauseChecks,
      written: [DEBT],
      inputs: [],
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#loops", file: "src/a.ts" }]);
  });
});
