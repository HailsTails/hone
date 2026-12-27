import { assert, describe, expect, it } from "vitest";

import type { CheckAddress } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ClauseChecks } from "../../../domain/records/upgrade/clause-checks.ts";
import type { RecordInput } from "../../../domain/records/upgrade/records-mapping.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { createClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { CarriedEntry } from "../../ports/records/written-records.ts";
import { mapWrittenToReachBeyondEntries } from "./written-reach.ts";

const LOOPS_CHECK: CheckAddress = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
};

const TEST_BODY_CHECK: CheckAddress = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
};

const DEBT = {
  kind: "stated-debt",
  answers: "loop-keyword#loops",
  note: "legacy loop",
} as const;

describe("mapWrittenToReachBeyondEntries", () => {
  it("finds no record beyond the entries when each sits at a check of one entry's clause and file", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks: ClauseChecks<CheckAddress> = createClauseIndex({
      entries: [
        [loops.value, [LOOPS_CHECK]],
        [testBody.value, [TEST_BODY_CHECK]],
      ],
    });
    const inputs: readonly RecordInput<CarriedEntry>[] = [
      {
        kind: "file-carve-out",
        record: {
          kind: "file-carve-out",
          clause: loops.value,
          mechanism: "walker",
          file: file.value,
          reason: "legacy loop",
        },
        entry: { kind: "file-carve-out" },
        answer: { credit: "findings", checks: [LOOPS_CHECK] },
      },
      {
        kind: "authorised-location",
        record: { clause: testBody.value, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = mapWrittenToReachBeyondEntries({
      clauseChecks,
      written: [
        { ...DEBT, file: file.value },
        {
          kind: "carried",
          answers: "rebinding#test-body",
          file: file.value,
          carried: { kind: "authorised-location" },
        },
      ],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([]);
  });

  it("names a whole-symptom record, which reaches every check of the symptom", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks: ClauseChecks<CheckAddress> = createClauseIndex({
      entries: [[loops.value, [LOOPS_CHECK]]],
    });
    const inputs: readonly RecordInput<CarriedEntry>[] = [
      {
        kind: "authorised-location",
        record: { clause: loops.value, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = mapWrittenToReachBeyondEntries({
      clauseChecks,
      written: [{ kind: "stated-debt", answers: "loop-keyword", file: file.value, note: "x" }],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword", file: "src/a.ts" }]);
  });

  it("names a record at a file no entry holds", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const unheldFile = createRepoPath("src/b.ts");
    assert(unheldFile.outcome === "ok");
    const clauseChecks: ClauseChecks<CheckAddress> = createClauseIndex({
      entries: [[loops.value, [LOOPS_CHECK]]],
    });
    const inputs: readonly RecordInput<CarriedEntry>[] = [
      {
        kind: "authorised-location",
        record: { clause: loops.value, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = mapWrittenToReachBeyondEntries({
      clauseChecks,
      written: [{ ...DEBT, file: unheldFile.value }],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#loops", file: "src/b.ts" }]);
  });

  it("names a record at a check of a clause no entry holds at that file", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks: ClauseChecks<CheckAddress> = createClauseIndex({
      entries: [
        [loops.value, [LOOPS_CHECK]],
        [testBody.value, [TEST_BODY_CHECK]],
      ],
    });
    const inputs: readonly RecordInput<CarriedEntry>[] = [
      {
        kind: "authorised-location",
        record: { clause: loops.value, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = mapWrittenToReachBeyondEntries({
      clauseChecks,
      written: [
        { kind: "stated-debt", answers: "rebinding#test-body", file: file.value, note: "x" },
      ],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "rebinding#test-body", file: "src/a.ts" }]);
  });

  it("names a record at a check the catalogue does not hold", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks: ClauseChecks<CheckAddress> = createClauseIndex({
      entries: [[loops.value, [LOOPS_CHECK]]],
    });
    const inputs: readonly RecordInput<CarriedEntry>[] = [
      {
        kind: "authorised-location",
        record: { clause: loops.value, file: file.value },
        entry: { kind: "authorised-location" },
        answer: { reach: "whole-clause" },
      },
    ];

    const reachBeyondEntries = mapWrittenToReachBeyondEntries({
      clauseChecks,
      written: [
        { kind: "stated-debt", answers: "loop-keyword#unknown", file: file.value, note: "x" },
      ],
      inputs,
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#unknown", file: "src/a.ts" }]);
  });

  it("holds a record within a team's entry when Hone holds a check of the same address on another clause", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const acmeLoopsClause = { ...loops.value, ruleSet: acme };
    const acmeLoopsCheck: CheckAddress = {
      name: "loops",
      symptom: { ruleSet: acme, name: "loop-keyword" },
    };
    const clauseChecks: ClauseChecks<CheckAddress> = createClauseIndex({
      entries: [
        [loops.value, [LOOPS_CHECK]],
        [acmeLoopsClause, [acmeLoopsCheck]],
      ],
    });
    const inputs: readonly RecordInput<CarriedEntry>[] = [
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

    const beyond = mapWrittenToReachBeyondEntries({
      clauseChecks,
      written: [{ ...DEBT, file: file.value }],
      inputs,
    });

    expect(beyond).toEqual([]);
  });

  it("names every record when no entry was held", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const clauseChecks: ClauseChecks<CheckAddress> = createClauseIndex({ entries: [] });

    const reachBeyondEntries = mapWrittenToReachBeyondEntries({
      clauseChecks,
      written: [{ ...DEBT, file: file.value }],
      inputs: [],
    });

    expect(reachBeyondEntries).toEqual([{ symptom: "loop-keyword#loops", file: "src/a.ts" }]);
  });
});
