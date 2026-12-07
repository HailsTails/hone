import { assert, describe, expect, it } from "vitest";

import type { AttributedNativeException, Finding } from "../../finding/governance.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import {
  type InheritedDebtOutcome,
  inheritedDebtEntriesOf,
  inheritedDebtOf,
  type InheritedDebtRequest,
  reachedDebtOf,
} from "./inherited-debt.ts";

const LOOPS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};
const CASTS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-2"),
  clause: clauseIdOf("cast-expressions"),
};
const TEAM_CLAUSE = {
  ruleSet: { name: ruleSetNameOf("team") },
  discipline: disciplineIdOf("TM-1"),
  clause: clauseIdOf("no-tmp-files"),
};
const AUDIT = "walker" as const;
const ESLINT = "eslint" as const;
const LEGACY_FOLDER = "src/legacy";
const SOURCE_FOLDER = "src";
const BASKET = "src/basket.ts";
const LEGACY = "src/legacy/report.ts";
const FRESH = "src/fresh.ts";
const MOVED_BASKET = "src/checkout/basket.ts";
const SINGLE_FILE = "discipline-exceptions.json";
const LOCATIONS_FILE = "discipline-exceptions/authorised-locations/cd-15.json";
const CARVE_OUTS_FILE = "discipline-exceptions/file-carve-outs/cd-15.json";

const findingAt = (request: {
  readonly clause: Finding["clause"];
  readonly file: Finding["file"];
  readonly line: number;
}): Finding => ({
  clause: request.clause,
  mechanism: AUDIT,
  file: request.file,
  anchor: { line: request.line, column: 0 },
  snippet: "const total = 0;",
});

const directiveAt = (request: {
  readonly file: Finding["file"];
  readonly line: number;
}): AttributedNativeException => ({
  kind: "inline-disable",
  clause: CASTS,
  mechanism: AUDIT,
  file: request.file,
  line: request.line,
  text: "// @ts-expect-error",
  reach: "one-clause",
});

const NOTHING = {
  findings: [],
  unrecorded: [],
  existing: [],
  leave: [],
  basePathOfRenamed: new Map(),
  refusing: [],
} satisfies Omit<InheritedDebtRequest, "inBase">;

describe("inheritedDebtOf choosing pairs", () => {
  it("names each clause and file once, however many findings it holds, ordered by file and then clause", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [
        findingAt({ clause: LOOPS, file: legacy.value, line: 3 }),
        findingAt({ clause: LOOPS, file: basket.value, line: 9 }),
        findingAt({ clause: LOOPS, file: basket.value, line: 4 }),
        findingAt({ clause: CASTS, file: basket.value, line: 2 }),
      ],
    });

    expect(inheritedDebt).toEqual([
      { clause: LOOPS, file: basket.value, effect: "recorded" },
      { clause: CASTS, file: basket.value, effect: "recorded" },
      { clause: LOOPS, file: legacy.value, effect: "recorded" },
    ]);
  });

  it("records an unrecorded inline disable or directive as debt on its clause and file, beside a finding there", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: CASTS, file: basket.value, line: 2 })],
      unrecorded: [
        directiveAt({ file: basket.value, line: 7 }),
        directiveAt({ file: legacy.value, line: 1 }),
      ],
    });

    expect(inheritedDebt).toEqual([
      { clause: CASTS, file: basket.value, effect: "recorded" },
      { clause: CASTS, file: legacy.value, effect: "recorded" },
    ]);
  });

  it("leaves every other unrecorded native exception to the person, since a file record cannot hold it the same way", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      unrecorded: [
        { kind: "config-override", clause: LOOPS, mechanism: AUDIT, file: basket.value },
        {
          kind: "command-line-option",
          clause: LOOPS,
          mechanism: AUDIT,
          location: packageFile.value,
          script: "lint",
          option: "--rule",
          cause: { kind: "weakens-run" },
        },
      ],
    });

    expect(inheritedDebt).toEqual([]);
  });
});

describe("inheritedDebtOf writing nothing for a pair", () => {
  it("does not record a pair that already has a record on that clause and file, whatever its kind or how its clause is spelled, naming the file that holds it", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const singleFile = createRepoPath(SINGLE_FILE);
    assert(singleFile.outcome === "ok");
    const locationsFile = createRepoPath(LOCATIONS_FILE);
    assert(locationsFile.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [
        findingAt({ clause: LOOPS, file: basket.value, line: 4 }),
        findingAt({ clause: LOOPS, file: legacy.value, line: 4 }),
      ],
      existing: [
        {
          place: { layout: "single-file", file: singleFile.value, index: 0 },
          entry: {
            kind: "file-carve-out",
            clause: "hone/CD-15#loops",
            file: "src/basket.ts",
            reason: "forfeited since the base",
          },
        },
        {
          place: { layout: "split", file: locationsFile.value, index: 0 },
          entry: {
            kind: "authorised-location",
            clause: "CD-15#loops",
            file: "src/legacy/report.ts",
            reason: "an invalid one",
          },
        },
      ],
    });

    expect(inheritedDebt).toEqual([
      {
        clause: LOOPS,
        file: basket.value,
        effect: "already-recorded",
        heldIn: "discipline-exceptions.json",
      },
      {
        clause: LOOPS,
        file: legacy.value,
        effect: "already-recorded",
        heldIn: "discipline-exceptions/authorised-locations/cd-15.json",
      },
    ]);
  });

  it("names the first file holding a pair recorded twice", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const locationsFile = createRepoPath(LOCATIONS_FILE);
    assert(locationsFile.outcome === "ok");
    const carveOutsFile = createRepoPath(CARVE_OUTS_FILE);
    assert(carveOutsFile.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: LOOPS, file: basket.value, line: 4 })],
      existing: [
        {
          place: { layout: "split", file: locationsFile.value, index: 0 },
          entry: {
            kind: "authorised-location",
            clause: "CD-15#loops",
            file: "src/basket.ts",
            reason: "held",
          },
        },
        {
          place: { layout: "split", file: carveOutsFile.value, index: 0 },
          entry: {
            kind: "file-carve-out",
            clause: "CD-15#loops",
            file: "src/basket.ts",
            reason: "held twice",
          },
        },
      ],
    });

    expect(inheritedDebt).toEqual([
      {
        clause: LOOPS,
        file: basket.value,
        effect: "already-recorded",
        heldIn: "discipline-exceptions/authorised-locations/cd-15.json",
      },
    ]);
  });

  it("is not stopped by a clause-wide carve-out or by an entry whose clause cannot be read", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const singleFile = createRepoPath(SINGLE_FILE);
    assert(singleFile.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: LOOPS, file: basket.value, line: 4 })],
      existing: [
        {
          place: { layout: "single-file", file: singleFile.value, index: 0 },
          entry: {
            kind: "clause-wide-carve-out",
            clause: "CD-15#loops",
            reason: "refused for its chain",
            whyChain: {},
          },
        },
        {
          place: { layout: "single-file", file: singleFile.value, index: 1 },
          entry: {
            kind: "file-carve-out",
            clause: "not an address",
            file: "src/basket.ts",
            reason: "unreadable",
          },
        },
      ],
    });

    expect(inheritedDebt).toEqual([{ clause: LOOPS, file: basket.value, effect: "recorded" }]);
  });
});

describe("inheritedDebtOf leaving a pair for a person", () => {
  it("leaves a file under a --leave path, naming the path, for a person to record as an authorised location", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacyFolder = createRepoPath(LEGACY_FOLDER);
    assert(legacyFolder.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [
        findingAt({ clause: LOOPS, file: legacy.value, line: 3 }),
        findingAt({ clause: LOOPS, file: basket.value, line: 3 }),
      ],
      leave: [legacyFolder.value, basket.value],
    });

    expect(inheritedDebt).toEqual([
      { clause: LOOPS, file: basket.value, effect: "left", under: basket.value },
      { clause: LOOPS, file: legacy.value, effect: "left", under: legacyFolder.value },
    ]);
  });

  it("does not take a --leave folder for a prefix of a longer name", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const legFolder = createRepoPath("src/leg");
    assert(legFolder.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: LOOPS, file: legacy.value, line: 3 })],
      leave: [legFolder.value],
    });

    expect(inheritedDebt).toEqual([{ clause: LOOPS, file: legacy.value, effect: "recorded" }]);
  });

  it("does not record a file the base revision does not hold, since nothing in it was inherited", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const fresh = createRepoPath(FRESH);
    assert(fresh.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: LOOPS, file: fresh.value, line: 1 })],
    });

    expect(inheritedDebt).toEqual([{ clause: LOOPS, file: fresh.value, effect: "new-file" }]);
  });

  it("records a file git saw renamed from a path the base revision holds, at its new path, since its debt was inherited", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value]),
      basePathOfRenamed: new Map([
        [movedBasket.value, { basePath: basket.value, content: "edited" }],
      ]),
      findings: [findingAt({ clause: LOOPS, file: movedBasket.value, line: 3 })],
    });

    expect(inheritedDebt).toEqual([{ clause: LOOPS, file: movedBasket.value, effect: "recorded" }]);
  });

  it("does not record a new file beside a renamed one, since git saw no rename of it", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const fresh = createRepoPath(FRESH);
    assert(fresh.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value]),
      basePathOfRenamed: new Map([
        [movedBasket.value, { basePath: basket.value, content: "edited" }],
      ]),
      findings: [
        findingAt({ clause: LOOPS, file: movedBasket.value, line: 3 }),
        findingAt({ clause: LOOPS, file: fresh.value, line: 1 }),
      ],
    });

    expect(inheritedDebt).toEqual([
      { clause: LOOPS, file: movedBasket.value, effect: "recorded" },
      { clause: LOOPS, file: fresh.value, effect: "new-file" },
    ]);
  });

  it("does not record a renamed file whose old path the base revision does not hold", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([legacy.value]),
      basePathOfRenamed: new Map([
        [movedBasket.value, { basePath: basket.value, content: "edited" }],
      ]),
      findings: [findingAt({ clause: LOOPS, file: movedBasket.value, line: 3 })],
    });

    expect(inheritedDebt).toEqual([{ clause: LOOPS, file: movedBasket.value, effect: "new-file" }]);
  });

  it("does not record a clause whose discipline refuses exceptions", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: TEAM_CLAUSE, file: basket.value, line: 1 })],
      refusing: [TEAM_CLAUSE],
    });

    expect(inheritedDebt).toEqual([{ clause: TEAM_CLAUSE, file: basket.value, effect: "refused" }]);
  });
});

describe("inheritedDebtEntriesOf", () => {
  it("writes one file carve-out naming only its clause and file for each recorded pair, with the clause as the report prints it", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const fresh = createRepoPath(FRESH);
    assert(fresh.outcome === "ok");

    const inheritedDebtEntries = inheritedDebtEntriesOf({
      outcomes: [
        { clause: TEAM_CLAUSE, file: basket.value, effect: "recorded" },
        { clause: LOOPS, file: legacy.value, effect: "left", under: legacy.value },
        { clause: LOOPS, file: fresh.value, effect: "new-file" },
      ],
    });

    expect(inheritedDebtEntries).toEqual([
      { kind: "file-carve-out", clause: "team/TM-1#no-tmp-files", file: "src/basket.ts" },
    ]);
  });
});

describe("reachedDebtOf", () => {
  it("turns a recorded pair into nested-configuration only where its clause's mechanism cannot project into the folder holding the file", () => {
    const legacyFolder = createRepoPath(LEGACY_FOLDER);
    assert(legacyFolder.outcome === "ok");
    const sourceFolder = createRepoPath(SOURCE_FOLDER);
    assert(sourceFolder.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const recordedInLegacy: readonly InheritedDebtOutcome[] = [
      { clause: CASTS, file: legacy.value, effect: "recorded" },
      { clause: LOOPS, file: legacy.value, effect: "recorded" },
      { clause: LOOPS, file: basket.value, effect: "recorded" },
      { clause: TEAM_CLAUSE, file: legacy.value, effect: "left", under: legacyFolder.value },
    ];

    const reachedDebt = reachedDebtOf({
      outcomes: recordedInLegacy,
      unprojected: [
        { mechanism: ESLINT, folder: legacyFolder.value, selectionFolder: sourceFolder.value },
      ],
      mechanisms: new Map([
        ["CD-2#cast-expressions", AUDIT],
        ["CD-15#loops", ESLINT],
        ["team/TM-1#no-tmp-files", ESLINT],
      ]),
    });

    expect(reachedDebt).toEqual([
      { clause: CASTS, file: legacy.value, effect: "recorded" },
      {
        clause: LOOPS,
        file: legacy.value,
        effect: "nested-configuration",
        under: legacyFolder.value,
        selectionFolder: sourceFolder.value,
        mechanism: ESLINT,
      },
      { clause: LOOPS, file: basket.value, effect: "recorded" },
      { clause: TEAM_CLAUSE, file: legacy.value, effect: "left", under: legacyFolder.value },
    ]);
  });

  it("keeps every outcome when each mechanism projects into every folder", () => {
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacyFolder = createRepoPath(LEGACY_FOLDER);
    assert(legacyFolder.outcome === "ok");
    const recordedInLegacy: readonly InheritedDebtOutcome[] = [
      { clause: CASTS, file: legacy.value, effect: "recorded" },
      { clause: LOOPS, file: legacy.value, effect: "recorded" },
      { clause: LOOPS, file: basket.value, effect: "recorded" },
      { clause: TEAM_CLAUSE, file: legacy.value, effect: "left", under: legacyFolder.value },
    ];

    const reachedDebt = reachedDebtOf({
      outcomes: recordedInLegacy,
      unprojected: [],
      mechanisms: new Map([["CD-15#loops", ESLINT]]),
    });

    expect(reachedDebt).toEqual(recordedInLegacy);
  });
});
