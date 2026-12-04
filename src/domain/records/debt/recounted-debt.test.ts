import { describe, expect, it } from "vitest";

import type { CheckFinding } from "../../finding/governance.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { AnsweredFinding, HeldException } from "../answering/answering.ts";
import type { Debt, PlacedRecord } from "../hone-records/hone-record.ts";
import { createRecountedDebt } from "./recounted-debt.ts";

const ORDER = repoPathOf("src/order.ts");

const LEDGER = repoPathOf("hone-records/debt/loop-keyword.json");

const LOOP_IN_ORDER: CheckFinding = {
  ruleSet: "hone",
  check: "loop-keyword#loop-statement",
  mechanism: "walker",
  file: ORDER,
  anchor: { line: 3, column: 2 },
  snippet: "for",
};

const UNCOUNTED_DEBT: Debt = {
  kind: "debt",
  file: ORDER,
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
  },
  holding: { held: "stated" },
};

const UNTOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

const COUNTED_ONCE: PlacedRecord = {
  place: { file: LEDGER, index: 0 },
  record: { ...UNCOUNTED_DEBT, findings: 1 },
};

describe("createRecountedDebt", () => {
  it("lowers a count that fell, on a file the change touched", () => {
    const placed: PlacedRecord = {
      place: { file: LEDGER, index: 0 },
      record: { ...UNCOUNTED_DEBT, findings: 3 },
    };
    const answered: readonly AnsweredFinding[] = [{ finding: LOOP_IN_ORDER, by: [placed] }];
    const touched: TouchedSet = { measured: "yes", paths: new Set([ORDER]) };

    const recounted = createRecountedDebt({ answered, held: [], touched });

    expect(recounted).toEqual([
      { place: placed.place, debt: { ...UNCOUNTED_DEBT, findings: 3 }, findings: 1 },
    ]);
  });

  it.each<{ readonly name: string; readonly answered: readonly AnsweredFinding[] }>([
    { name: "held", answered: [{ finding: LOOP_IN_ORDER, by: [COUNTED_ONCE] }] },
    {
      name: "rose above",
      answered: [
        { finding: LOOP_IN_ORDER, by: [COUNTED_ONCE] },
        { finding: { ...LOOP_IN_ORDER, anchor: { line: 9, column: 2 } }, by: [COUNTED_ONCE] },
      ],
    },
  ])("leaves a count of 1 that the run's findings $name", ({ answered }) => {
    const recounted = createRecountedDebt({ answered, held: [], touched: UNTOUCHED });

    expect(recounted).toEqual([]);
  });

  it("writes a missing count on a file the change left alone", () => {
    const placed: PlacedRecord = { place: { file: LEDGER, index: 2 }, record: UNCOUNTED_DEBT };
    const answered: readonly AnsweredFinding[] = [
      { finding: LOOP_IN_ORDER, by: [placed] },
      { finding: { ...LOOP_IN_ORDER, anchor: { line: 9, column: 2 } }, by: [placed] },
    ];

    const recounted = createRecountedDebt({ answered, held: [], touched: UNTOUCHED });

    expect(recounted).toEqual([{ place: placed.place, debt: UNCOUNTED_DEBT, findings: 2 }]);
  });

  it.each<[string, TouchedSet]>([
    ["touched by the change", { measured: "yes", paths: new Set([ORDER]) }],
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
  ])("writes no missing count on a file %s", (_case, touched) => {
    const placed: PlacedRecord = { place: { file: LEDGER, index: 0 }, record: UNCOUNTED_DEBT };
    const answered: readonly AnsweredFinding[] = [{ finding: LOOP_IN_ORDER, by: [placed] }];

    const recounted = createRecountedDebt({ answered, held: [], touched });

    expect(recounted).toEqual([]);
  });

  it("writes a count of 0 on debt held only by an inline disable", () => {
    const placed: PlacedRecord = { place: { file: LEDGER, index: 0 }, record: UNCOUNTED_DEBT };
    const held: readonly HeldException[] = [
      {
        exception: {
          ruleSet: "hone",
          kind: "inline-disable",
          check: "loop-keyword#loop-statement",
          file: ORDER,
          line: 3,
          text: "// eslint-disable-next-line",
          reach: "one-check",
          mechanism: "eslint",
        },
        by: [placed],
      },
    ];

    const recounted = createRecountedDebt({ answered: [], held, touched: UNTOUCHED });

    expect(recounted).toEqual([{ place: placed.place, debt: UNCOUNTED_DEBT, findings: 0 }]);
  });

  it("recounts no debt carried from version 1, so the carried record stays as it was at the base", () => {
    const placed: PlacedRecord = {
      place: { file: LEDGER, index: 0 },
      record: {
        ...UNCOUNTED_DEBT,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const answered: readonly AnsweredFinding[] = [{ finding: LOOP_IN_ORDER, by: [placed] }];

    const recounted = createRecountedDebt({ answered, held: [], touched: UNTOUCHED });

    expect(recounted).toEqual([]);
  });

  it("writes a missing count on debt that answers a finding beside an authorised location", () => {
    const debtPlaced: PlacedRecord = { place: { file: LEDGER, index: 0 }, record: UNCOUNTED_DEBT };
    const authorisedPlaced: PlacedRecord = {
      place: { file: repoPathOf("hone-records/authorised-location/loop-keyword.json"), index: 0 },
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "loop-keyword" },
        reach: {
          reaches: "one-check",
          check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
        },
        file: ORDER,
        holding: {
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "established" },
          binding: { binds: "check-and-file" },
        },
      },
    };
    const answered: readonly AnsweredFinding[] = [
      { finding: LOOP_IN_ORDER, by: [authorisedPlaced, debtPlaced] },
    ];

    const recounted = createRecountedDebt({ answered, held: [], touched: UNTOUCHED });

    expect(recounted).toEqual([{ place: debtPlaced.place, debt: UNCOUNTED_DEBT, findings: 1 }]);
  });

  it("recounts no record that is not debt", () => {
    const placed: PlacedRecord = {
      place: { file: repoPathOf("hone-records/authorised-location/loop-keyword.json"), index: 0 },
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "loop-keyword" },
        reach: {
          reaches: "one-check",
          check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
        },
        file: ORDER,
        holding: {
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "established" },
          binding: { binds: "check-and-file" },
        },
      },
    };
    const answered: readonly AnsweredFinding[] = [{ finding: LOOP_IN_ORDER, by: [placed] }];

    const recounted = createRecountedDebt({ answered, held: [], touched: UNTOUCHED });

    expect(recounted).toEqual([]);
  });
});
