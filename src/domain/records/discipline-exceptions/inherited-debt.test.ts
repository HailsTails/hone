import { assert, describe, expect, it } from "vitest";

import type { AttributedNativeException, Finding } from "../../finding/governance.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import {
  type InheritedDebtOutcome,
  inheritedDebtEntriesOf,
  inheritedDebtOf,
  type InheritedDebtRequest,
  reachedDebtOf,
} from "./inherited-debt.ts";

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
const MECHANISMS_BY_CLAUSE = new Map([
  ["CD-2#cast-expressions", AUDIT],
  ["CD-15#loops", ESLINT],
  ["team/TM-1#no-tmp-files", ESLINT],
]);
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

const createDirective = (request: {
  readonly clause: Finding["clause"];
  readonly file: Finding["file"];
  readonly line: number;
}): AttributedNativeException => ({
  kind: "inline-disable",
  clause: request.clause,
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
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, casts] = addresses.value;
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [
        findingAt({ clause: loops, file: legacy.value, line: 3 }),
        findingAt({ clause: loops, file: basket.value, line: 9 }),
        findingAt({ clause: loops, file: basket.value, line: 4 }),
        findingAt({ clause: casts, file: basket.value, line: 2 }),
      ],
    });

    expect(inheritedDebt).toEqual([
      { clause: loops, file: basket.value, effect: "recorded" },
      { clause: casts, file: basket.value, effect: "recorded" },
      { clause: loops, file: legacy.value, effect: "recorded" },
    ]);
  });

  it("records an unrecorded inline disable or directive as debt on its clause and file, beside a finding there", () => {
    const castsAddress = createClauseAddress("CD-2#cast-expressions");
    assert(castsAddress.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: castsAddress.value, file: basket.value, line: 2 })],
      unrecorded: [
        createDirective({ clause: castsAddress.value, file: basket.value, line: 7 }),
        createDirective({ clause: castsAddress.value, file: legacy.value, line: 1 }),
      ],
    });

    expect(inheritedDebt).toEqual([
      { clause: castsAddress.value, file: basket.value, effect: "recorded" },
      { clause: castsAddress.value, file: legacy.value, effect: "recorded" },
    ]);
  });

  it("leaves every other unrecorded native exception to the person, since a file record cannot hold it the same way", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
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
        {
          kind: "config-override",
          clause: loopsAddress.value,
          mechanism: AUDIT,
          file: basket.value,
        },
        {
          kind: "command-line-option",
          clause: loopsAddress.value,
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
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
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
        findingAt({ clause: loopsAddress.value, file: basket.value, line: 4 }),
        findingAt({ clause: loopsAddress.value, file: legacy.value, line: 4 }),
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
        clause: loopsAddress.value,
        file: basket.value,
        effect: "already-recorded",
        heldIn: "discipline-exceptions.json",
      },
      {
        clause: loopsAddress.value,
        file: legacy.value,
        effect: "already-recorded",
        heldIn: "discipline-exceptions/authorised-locations/cd-15.json",
      },
    ]);
  });

  it("names the first file holding a pair recorded twice", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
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
      findings: [findingAt({ clause: loopsAddress.value, file: basket.value, line: 4 })],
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
        clause: loopsAddress.value,
        file: basket.value,
        effect: "already-recorded",
        heldIn: "discipline-exceptions/authorised-locations/cd-15.json",
      },
    ]);
  });

  it("is not stopped by a clause-wide carve-out or by an entry whose clause cannot be read", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const singleFile = createRepoPath(SINGLE_FILE);
    assert(singleFile.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: loopsAddress.value, file: basket.value, line: 4 })],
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

    expect(inheritedDebt).toEqual([
      { clause: loopsAddress.value, file: basket.value, effect: "recorded" },
    ]);
  });
});

describe("inheritedDebtOf leaving a pair for a person", () => {
  it("leaves a file under a --leave path, naming the path, for a person to record as an authorised location", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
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
        findingAt({ clause: loopsAddress.value, file: legacy.value, line: 3 }),
        findingAt({ clause: loopsAddress.value, file: basket.value, line: 3 }),
      ],
      leave: [legacyFolder.value, basket.value],
    });

    expect(inheritedDebt).toEqual([
      { clause: loopsAddress.value, file: basket.value, effect: "left", under: basket.value },
      { clause: loopsAddress.value, file: legacy.value, effect: "left", under: legacyFolder.value },
    ]);
  });

  it("does not take a --leave folder for a prefix of a longer name", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const legFolder = createRepoPath("src/leg");
    assert(legFolder.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: loopsAddress.value, file: legacy.value, line: 3 })],
      leave: [legFolder.value],
    });

    expect(inheritedDebt).toEqual([
      { clause: loopsAddress.value, file: legacy.value, effect: "recorded" },
    ]);
  });

  it("does not record a file the base revision does not hold, since nothing in it was inherited", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const fresh = createRepoPath(FRESH);
    assert(fresh.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: loopsAddress.value, file: fresh.value, line: 1 })],
    });

    expect(inheritedDebt).toEqual([
      { clause: loopsAddress.value, file: fresh.value, effect: "new-file" },
    ]);
  });

  it("records a file git saw renamed from a path the base revision holds, at its new path, since its debt was inherited", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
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
      findings: [findingAt({ clause: loopsAddress.value, file: movedBasket.value, line: 3 })],
    });

    expect(inheritedDebt).toEqual([
      { clause: loopsAddress.value, file: movedBasket.value, effect: "recorded" },
    ]);
  });

  it("does not record a new file beside a renamed one, since git saw no rename of it", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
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
        findingAt({ clause: loopsAddress.value, file: movedBasket.value, line: 3 }),
        findingAt({ clause: loopsAddress.value, file: fresh.value, line: 1 }),
      ],
    });

    expect(inheritedDebt).toEqual([
      { clause: loopsAddress.value, file: movedBasket.value, effect: "recorded" },
      { clause: loopsAddress.value, file: fresh.value, effect: "new-file" },
    ]);
  });

  it("does not record a renamed file whose old path the base revision does not hold", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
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
      findings: [findingAt({ clause: loopsAddress.value, file: movedBasket.value, line: 3 })],
    });

    expect(inheritedDebt).toEqual([
      { clause: loopsAddress.value, file: movedBasket.value, effect: "new-file" },
    ]);
  });

  it("does not record a clause whose discipline refuses exceptions", () => {
    const teamClauseAddress = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamClauseAddress.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const inheritedDebt = inheritedDebtOf({
      ...NOTHING,
      inBase: new Set([basket.value, legacy.value]),
      findings: [findingAt({ clause: teamClauseAddress.value, file: basket.value, line: 1 })],
      refusing: [teamClauseAddress.value],
    });

    expect(inheritedDebt).toEqual([
      { clause: teamClauseAddress.value, file: basket.value, effect: "refused" },
    ]);
  });
});

describe("inheritedDebtEntriesOf", () => {
  it("writes one file carve-out naming only its clause and file for each recorded pair, with the clause as the report prints it", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "team/TM-1#no-tmp-files"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, teamClause] = addresses.value;
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const fresh = createRepoPath(FRESH);
    assert(fresh.outcome === "ok");

    const inheritedDebtEntries = inheritedDebtEntriesOf({
      outcomes: [
        { clause: teamClause, file: basket.value, effect: "recorded" },
        { clause: loops, file: legacy.value, effect: "left", under: legacy.value },
        { clause: loops, file: fresh.value, effect: "new-file" },
      ],
    });

    expect(inheritedDebtEntries).toEqual([
      { kind: "file-carve-out", clause: "team/TM-1#no-tmp-files", file: "src/basket.ts" },
    ]);
  });
});

describe("reachedDebtOf", () => {
  it("turns a recorded pair into nested-configuration only where its clause's mechanism cannot project into the folder holding the file", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-2#cast-expressions", "team/TM-1#no-tmp-files"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, casts, teamClause] = addresses.value;
    const legacyFolder = createRepoPath(LEGACY_FOLDER);
    assert(legacyFolder.outcome === "ok");
    const sourceFolder = createRepoPath(SOURCE_FOLDER);
    assert(sourceFolder.outcome === "ok");
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const recordedInLegacy: readonly InheritedDebtOutcome[] = [
      { clause: casts, file: legacy.value, effect: "recorded" },
      { clause: loops, file: legacy.value, effect: "recorded" },
      { clause: loops, file: basket.value, effect: "recorded" },
      { clause: teamClause, file: legacy.value, effect: "left", under: legacyFolder.value },
    ];

    const reachedDebt = reachedDebtOf({
      outcomes: recordedInLegacy,
      unprojected: [
        { mechanism: ESLINT, folder: legacyFolder.value, selectionFolder: sourceFolder.value },
      ],
      mechanisms: MECHANISMS_BY_CLAUSE,
    });

    expect(reachedDebt).toEqual([
      { clause: casts, file: legacy.value, effect: "recorded" },
      {
        clause: loops,
        file: legacy.value,
        effect: "nested-configuration",
        under: legacyFolder.value,
        selectionFolder: sourceFolder.value,
        mechanism: ESLINT,
      },
      { clause: loops, file: basket.value, effect: "recorded" },
      { clause: teamClause, file: legacy.value, effect: "left", under: legacyFolder.value },
    ]);
  });

  it("keeps every outcome when each mechanism projects into every folder", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-2#cast-expressions", "team/TM-1#no-tmp-files"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, casts, teamClause] = addresses.value;
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const legacyFolder = createRepoPath(LEGACY_FOLDER);
    assert(legacyFolder.outcome === "ok");
    const recordedInLegacy: readonly InheritedDebtOutcome[] = [
      { clause: casts, file: legacy.value, effect: "recorded" },
      { clause: loops, file: legacy.value, effect: "recorded" },
      { clause: loops, file: basket.value, effect: "recorded" },
      { clause: teamClause, file: legacy.value, effect: "left", under: legacyFolder.value },
    ];

    const reachedDebt = reachedDebtOf({
      outcomes: recordedInLegacy,
      unprojected: [],
      mechanisms: new Map([["CD-15#loops", ESLINT]]),
    });

    expect(reachedDebt).toEqual(recordedInLegacy);
  });
});
