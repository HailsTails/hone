import { assert, describe, expect, it } from "vitest";

import { createCheckEngines, type HeldCheck } from "../../language-layer/rule-content.ts";
import type { Check } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { Debt, Deviation, PlacedRecord, StatedDebt } from "../hone-records/hone-record.ts";
import { createMeasurementIndex, type RunMeasurement } from "../measurement/measured-at.ts";
import {
  createDebtCounts,
  createUndercountedDebts,
  type DebtCount,
  mapDebtCountsToMiscounted,
  mapDebtCountsToNotes,
} from "./debt-counts.ts";
import { createFindingCounts } from "./finding-counts.ts";

const ORDER = "src/order.ts";

const LEDGER = "hone-records/debt/loop-keyword.json";

const LOOP_KEYWORD = { ruleSet: TOOL_RULE_SET, name: "loop-keyword" };

const FOR_OF: Check = {
  name: "for-of",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/for-of.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

const WHILE: Check = { ...FOR_OF, name: "while", page: "loop-keyword/while.md" };

const CHECKS: readonly HeldCheck<"recipes">[] = [
  { ...FOR_OF, heldSymptom: { recipes: [] } },
  { ...WHILE, heldSymptom: { recipes: [] } },
];

const ENGINES = createCheckEngines({ catalogues: [{ checks: CHECKS }] });

const SELECTED: RunMeasurement["selected"] = ["loop-keyword#for-of", "loop-keyword#while"];

describe("createDebtCounts", () => {
  it("counts a credited debt by the findings at every check it reaches on its file, in total and per check, once each was measured there", () => {
    const roots = everyOk({
      entries: [ORDER, LEDGER, "src/other.ts"] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [order, ledger, otherTs] = roots.value;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      holding: { held: "stated" },
    };
    const credited: PlacedRecord = { place: { file: ledger, index: 0 }, record: debt };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            generatedReaders: [],
            inapplicable: [],
            measured: [
              { check: "loop-keyword#for-of", file: order },
              { check: "loop-keyword#while", file: order },
            ],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });
    const counts = createFindingCounts({
      findings: [
        { check: "loop-keyword#for-of", file: order },
        { check: "loop-keyword#while", file: order },
        { check: "loop-keyword#while", file: otherTs },
      ],
    });

    const debtCounts = createDebtCounts({
      credited: [credited],
      checks: CHECKS,
      measurements,
      counts,
    });

    expect(debtCounts).toEqual([
      {
        place: credited.place,
        debt,
        answered: 2,
        checks: [
          { check: "loop-keyword#for-of", answered: 1 },
          { check: "loop-keyword#while", answered: 1 },
        ],
      },
    ]);
  });

  it("counts only the debt among credited records, leaving a deviation beside it out", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const deviation: Deviation = {
      kind: "deviation",
      recipe: LOOP_KEYWORD,
      file: order,
      reasonFails: "a",
      evidence: "b",
      ruleHolds: "c",
    };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: FOR_OF },
      file: order,
      holding: { held: "stated" },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            inapplicable: [],
            measured: [{ check: "loop-keyword#for-of", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [
        { place: { file: ledger, index: 0 }, record: deviation },
        { place: { file: ledger, index: 1 }, record: debt },
      ],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [{ check: "loop-keyword#for-of", file: order }] }),
    });

    expect(debtCounts).toEqual([
      {
        place: { file: ledger, index: 1 },
        debt,
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
    ]);
  });

  it("counts no carried debt with a reached check left unmeasured at its file, even one that already answers more than it records", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const debt: Debt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      findings: 0,
      holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            generatedReaders: [],
            inapplicable: [],
            measured: [{ check: "loop-keyword#for-of", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [{ place: { file: ledger, index: 0 }, record: debt }],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [{ check: "loop-keyword#for-of", file: order }] }),
    });

    expect(debtCounts).toEqual([]);
  });

  it.each<{
    readonly state: string;
    readonly selected: RunMeasurement["selected"];
    readonly generatedReaders?: RunMeasurement["generatedReaders"];
  }>([
    { state: "is not run", selected: ["loop-keyword#for-of"] },
    {
      state: "leaves a generated file alone",
      selected: SELECTED,
      generatedReaders: ["loop-keyword#while"],
    },
  ])(
    "counts whole-symptom debt by the checks that judge its file when another $state",
    ({ selected, generatedReaders = [] }) => {
      const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
      assert(roots.outcome === "ok");
      const [order, ledger] = roots.value;
      const forOf = { check: "loop-keyword#for-of", file: order } as const;
      const debt: StatedDebt = {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "whole-symptom" },
        file: order,
        holding: { held: "stated" },
      };
      const place = { file: ledger, index: 0 };
      const measurements = createMeasurementIndex({
        engines: ENGINES,
        measurements: {
          runs: [
            {
              mechanism: "walker",
              selected,
              generatedReaders,
              inapplicable: [],
              measured: [forOf],
            },
          ],
          tracked: [order],
          nestedRepositories: [],
          generated: [{ files: ["src"], outsideParty: "openapi" }],
          excluded: [],
          fixtures: [],
        },
      });

      const debtCounts = createDebtCounts({
        credited: [{ place, record: debt }],
        checks: CHECKS,
        measurements,
        counts: createFindingCounts({ findings: [forOf, forOf] }),
      });

      expect(debtCounts).toEqual([
        { place, debt, answered: 2, checks: [{ check: "loop-keyword#for-of", answered: 2 }] },
      ]);
    },
  );

  it("counts whole-symptom debt by the checks that judge its file when another does not apply there", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const forOf = { check: "loop-keyword#for-of", file: order } as const;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      holding: { held: "stated" },
    };
    const place = { file: ledger, index: 0 };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: SELECTED,
            generatedReaders: [],
            inapplicable: [{ check: "loop-keyword#while", file: order }],
            measured: [forOf],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [{ place, record: debt }],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [forOf, forOf] }),
    });

    expect(debtCounts).toEqual([
      { place, debt, answered: 2, checks: [{ check: "loop-keyword#for-of", answered: 2 }] },
    ]);
  });

  it("counts the findings answered by established carried debt when its check measured the file", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const carried: PlacedRecord = {
      place: { file: ledger, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: order,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            inapplicable: [],
            measured: [{ check: "loop-keyword#for-of", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [carried],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [{ check: "loop-keyword#for-of", file: order }] }),
    });

    expect(debtCounts).toEqual([
      {
        place: carried.place,
        debt: carried.record,
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
    ]);
  });

  it("reports a measured over-count when carried standing is unjudged", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const carried: PlacedRecord = {
      place: { file: ledger, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: order,
        findings: 3,
        holding: {
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            inapplicable: [],
            measured: [{ check: "loop-keyword#for-of", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const counts = createFindingCounts({
      findings: [{ check: "loop-keyword#for-of", file: order }],
    });

    const miscounted = mapDebtCountsToMiscounted({
      counts: createDebtCounts({
        credited: [carried],
        checks: CHECKS,
        measurements,
        counts,
      }),
    });

    expect(miscounted).toEqual([
      {
        place: carried.place,
        debt: carried.record,
        answered: 1,
        recorded: 3,
        reason: "miscounted",
        measured: "every-check",
      },
    ]);
  });
});

describe("createUndercountedDebts", () => {
  it("lists debt that already answers more than it records while a check it reaches could not judge its file", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const forOf = { check: "loop-keyword#for-of", file: order } as const;
    const place = { file: ledger, index: 0 };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      findings: 1,
      holding: { held: "stated" },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: SELECTED,
            generatedReaders: [],
            inapplicable: [],
            measured: [forOf],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const undercounted = createUndercountedDebts({
      credited: [{ place, record: debt }],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [forOf, forOf] }),
    });

    expect(undercounted).toEqual([
      { reason: "miscounted", measured: "some-checks", place, debt, recorded: 1, answered: 2 },
    ]);
  });

  it.each([
    { standing: "equal to", recorded: 2 },
    { standing: "above", recorded: 3 },
  ])(
    "lists no debt whose count is $standing what the checks that could judge its file find",
    ({ recorded }) => {
      const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
      assert(roots.outcome === "ok");
      const [order, ledger] = roots.value;
      const forOf = { check: "loop-keyword#for-of", file: order } as const;
      const place = { file: ledger, index: 0 };
      const debt: StatedDebt = {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "whole-symptom" },
        file: order,
        findings: recorded,
        holding: { held: "stated" },
      };
      const measurements = createMeasurementIndex({
        engines: ENGINES,
        measurements: {
          runs: [
            {
              mechanism: "walker",
              selected: SELECTED,
              generatedReaders: [],
              inapplicable: [],
              measured: [forOf],
            },
          ],
          tracked: [order],
          nestedRepositories: [],
          generated: [],
          excluded: [],
          fixtures: [],
        },
      });

      const undercounted = createUndercountedDebts({
        credited: [{ place, record: debt }],
        checks: CHECKS,
        measurements,
        counts: createFindingCounts({ findings: [forOf, forOf] }),
      });

      expect(undercounted).toEqual([]);
    },
  );

  it("leaves debt whose every check judged its file to its exact count", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const forOf = { check: "loop-keyword#for-of", file: order } as const;
    const place = { file: ledger, index: 0 };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      findings: 1,
      holding: { held: "stated" },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: SELECTED,
            generatedReaders: [],
            inapplicable: [],
            measured: [forOf, { check: "loop-keyword#while", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const undercounted = createUndercountedDebts({
      credited: [{ place, record: debt }],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [forOf, forOf] }),
    });

    expect(undercounted).toEqual([]);
  });
});

describe("mapDebtCountsToMiscounted", () => {
  it("lists each counted debt whose count is above or below what it answers, with both counts", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: FOR_OF },
      file: order,
      holding: { held: "stated" },
    };
    const counts: readonly DebtCount[] = [
      {
        place: { file: ledger, index: 0 },
        debt: { ...debt, findings: 3 },
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
      {
        place: { file: ledger, index: 1 },
        debt: { ...debt, findings: 1 },
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
      {
        place: { file: ledger, index: 2 },
        debt: { ...debt, findings: 1 },
        answered: 2,
        checks: [{ check: "loop-keyword#for-of", answered: 2 }],
      },
      {
        place: { file: ledger, index: 3 },
        debt,
        answered: 0,
        checks: [{ check: "loop-keyword#for-of", answered: 0 }],
      },
    ];

    const miscounted = mapDebtCountsToMiscounted({ counts });

    expect(miscounted).toEqual([
      {
        reason: "miscounted",
        measured: "every-check",
        place: { file: ledger, index: 0 },
        debt: { ...debt, findings: 3 },
        recorded: 3,
        answered: 1,
      },
      {
        reason: "miscounted",
        measured: "every-check",
        place: { file: ledger, index: 2 },
        debt: { ...debt, findings: 1 },
        recorded: 1,
        answered: 2,
      },
    ]);
  });
});

describe("mapDebtCountsToNotes", () => {
  it("notes each counted debt that records no count, by its place, and none that records zero", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const uncounted: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      holding: { held: "stated" },
    };
    const counts: readonly DebtCount[] = [
      {
        place: { file: ledger, index: 0 },
        debt: { ...uncounted, findings: 0 },
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
      {
        place: { file: ledger, index: 1 },
        debt: uncounted,
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
    ];

    const notes = mapDebtCountsToNotes({ counts });

    expect(notes).toEqual([
      { place: { file: ledger, index: 1 }, note: { kind: "count-missing", debt: uncounted } },
    ]);
  });
});
