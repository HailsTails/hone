import { assert, describe, expect, it } from "vitest";

import type { Check, Recipe, Symptom } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type {
  AuthorisedBinding,
  AuthorisedLocation,
  PlacedRecord,
  Debt,
  Deviation,
} from "./hone-record.ts";
import {
  movedPathRefusalsOf,
  recordsAtMovedPathsOf,
  recordsFollowingRenames,
} from "./records-following-renames.ts";

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const STUB_WITH_VI_FN: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "stub-with-vi-fn",
  title: "Stub with vi.fn",
  standing: "accepted",
  reason: { text: "a stub answers without logic", standing: "accepted" },
};

const BASKET = "src/basket.ts";

const MOVED_BASKET = "src/basket/basket.ts";

const TOTAL = "src/total.ts";

const DEBT_ON_BASKET = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "whole-symptom" },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const DEBT_ON_TOTAL = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "whole-symptom" },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const DEVIATION_ON_BASKET = {
  kind: "deviation",
  recipe: STUB_WITH_VI_FN,
  reasonFails: "the stub needs state",
  evidence: "the basket counts its calls",
  ruleHolds: "the test still owns its double",
} satisfies Omit<Deviation, "file">;

const CHARGE = "src/charge.ts";

const DEBT_RECORDS_FILE = "hone-records/debt/claimed-type.json";

const DEVIATION_RECORDS_FILE = "hone-records/deviations/stub-with-vi-fn.json";

const debtAt = (request: {
  readonly recordsFile: RepoPath;
  readonly index: number;
  readonly file: RepoPath;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: request.index },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "whole-symptom" },
    file: request.file,
    holding: { held: "stated" },
  },
});

describe("recordsFollowingRenames", () => {
  it("points each record named as moved at the path it moved to, leaving its place and every other record as it is", () => {
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");
    const stubWithViFnFile = createRepoPath("hone-records/deviations/stub-with-vi-fn.json");
    assert(stubWithViFnFile.outcome === "ok");
    const debtOnBasket: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...DEBT_ON_BASKET, file: basket.value },
    };
    const debtOnTotal: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 1 },
      record: { ...DEBT_ON_TOTAL, file: total.value },
    };
    const deviationOnBasket: PlacedRecord = {
      place: { file: stubWithViFnFile.value, index: 0 },
      record: { ...DEVIATION_ON_BASKET, file: basket.value },
    };

    const zodDependency: PlacedRecord = {
      place: { file: dependencyRecordsFile.value, index: 0 },
      record: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "hand-written parsing",
        whyNotEnough: "Each adapter would repeat its checks.",
      },
    };
    const followed = recordsFollowingRenames({
      records: [debtOnBasket, debtOnTotal, deviationOnBasket, zodDependency],
      moved: [
        { place: debtOnBasket.place, file: movedBasket.value },
        { place: deviationOnBasket.place, file: movedBasket.value },
      ],
    });

    expect(followed).toEqual([
      { place: debtOnBasket.place, record: { ...DEBT_ON_BASKET, file: movedBasket.value } },
      debtOnTotal,
      {
        place: deviationOnBasket.place,
        record: { ...DEVIATION_ON_BASKET, file: movedBasket.value },
      },
      zodDependency,
    ]);
  });
});

const deviationAt = (request: {
  readonly recordsFile: RepoPath;
  readonly index: number;
  readonly file: RepoPath;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: request.index },
  record: {
    kind: "deviation",
    recipe: STUB_WITH_VI_FN,
    file: request.file,
    reasonFails: "the stub needs state",
    evidence: "the basket counts its calls",
    ruleHolds: "the test still owns its double",
  },
});

describe("recordsFollowingRenames, an authorised location bound to an outside party", () => {
  it("points it at the path it moved to, keeping its check and party", () => {
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");

    const imports: Symptom = { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" };
    const importCheck: Check = {
      name: "import-or-require",
      symptom: imports,
      page: "outside-import-past-a-boundary/import-or-require.md",
      engines: [],
      forms: [],
      findingSpecifics: ["outside-party"],
    };
    const place = {
      file: outsideImportPastABoundaryFile.value,
      index: 0,
    };
    const holding: AuthorisedLocation["holding"] = {
      held: "carried",
      binding: { "outside-party": { kind: "package", dependency: "zod" } },
      entry: { reason: "zod stays here." },
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
    };
    const located: PlacedRecord = {
      place,
      record: {
        kind: "authorised-location",
        symptom: imports,
        reach: { reaches: "one-check", check: importCheck },
        file: basket.value,
        holding,
      },
    };

    const followed = recordsFollowingRenames({
      records: [located],
      moved: [{ place, file: movedBasket.value }],
    });

    expect(followed).toEqual([
      {
        place,
        record: {
          kind: "authorised-location",
          symptom: imports,
          reach: { reaches: "one-check", check: importCheck },
          file: movedBasket.value,
          holding,
        },
      },
    ]);
  });
});

describe("recordsAtMovedPathsOf", () => {
  it("names each record the base held at a path git saw renamed, with the path to repoint it to", () => {
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");
    const stubWithViFnFile = createRepoPath("hone-records/deviations/stub-with-vi-fn.json");
    assert(stubWithViFnFile.outcome === "ok");
    const debtOnBasket: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...DEBT_ON_BASKET, file: basket.value },
    };
    const debtOnTotal: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 1 },
      record: { ...DEBT_ON_TOTAL, file: total.value },
    };
    const deviationOnBasket: PlacedRecord = {
      place: { file: stubWithViFnFile.value, index: 0 },
      record: { ...DEVIATION_ON_BASKET, file: basket.value },
    };

    const zodDependency: PlacedRecord = {
      place: { file: dependencyRecordsFile.value, index: 0 },
      record: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "hand-written parsing",
        whyNotEnough: "Each adapter would repeat its checks.",
      },
    };
    const recordsAtMovedPaths = recordsAtMovedPathsOf({
      records: [debtOnBasket, debtOnTotal, deviationOnBasket, zodDependency],
      renamed: new Map([[movedBasket.value, { basePath: basket.value, content: "edited" }]]),
      held: [debtOnBasket.record, debtOnTotal.record, deviationOnBasket.record],
    });

    expect(recordsAtMovedPaths).toEqual([
      { place: debtOnBasket.place, file: movedBasket.value },
      { place: deviationOnBasket.place, file: movedBasket.value },
    ]);
  });

  it("names nothing when git saw no rename", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const debtOnBasket: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...DEBT_ON_BASKET, file: basket.value },
    };
    const recordsAtMovedPaths = recordsAtMovedPathsOf({
      records: [debtOnBasket],
      renamed: new Map(),
      held: [debtOnBasket.record],
    });

    expect(recordsAtMovedPaths).toEqual([]);
  });

  it("names a record whose place shifted since the base, after an entry ahead of it was pruned", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");

    const recordsAtMovedPaths = recordsAtMovedPathsOf({
      records: [debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value })],
      renamed: new Map([[movedBasket.value, { basePath: basket.value, content: "unchanged" }]]),
      held: [
        debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: total.value }).record,
        debtAt({ recordsFile: debtRecordsFile.value, index: 1, file: basket.value }).record,
      ],
    });

    expect(recordsAtMovedPaths).toEqual([
      {
        place: debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value }).place,
        file: movedBasket.value,
      },
    ]);
  });

  it("names only the record still at the moved path when two records held the same file and one is repointed", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const deviationRecordsFile = createRepoPath(DEVIATION_RECORDS_FILE);
    assert(deviationRecordsFile.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const recordsAtMovedPaths = recordsAtMovedPathsOf({
      records: [
        debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: movedBasket.value }),
        deviationAt({ recordsFile: deviationRecordsFile.value, index: 0, file: basket.value }),
      ],
      renamed: new Map([[movedBasket.value, { basePath: basket.value, content: "unchanged" }]]),
      held: [
        debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value }).record,
        deviationAt({ recordsFile: deviationRecordsFile.value, index: 0, file: basket.value })
          .record,
      ],
    });

    expect(recordsAtMovedPaths).toEqual([
      {
        place: deviationAt({
          recordsFile: deviationRecordsFile.value,
          index: 0,
          file: basket.value,
        }).place,
        file: movedBasket.value,
      },
    ]);
  });

  it("names a record on the first path of a chain of renames, and not once it is repointed to the path the chain gave it", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const charge = createRepoPath(CHARGE);
    assert(charge.outcome === "ok");

    const renamed = new Map([
      [total.value, { basePath: basket.value, content: "unchanged" as const }],
      [charge.value, { basePath: total.value, content: "unchanged" as const }],
    ]);
    const held = [
      debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value }).record,
    ];
    expect({
      before: recordsAtMovedPathsOf({
        records: [debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value })],
        renamed,
        held,
      }),
      after: recordsAtMovedPathsOf({
        records: [debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: total.value })],
        renamed,
        held,
      }),
    }).toEqual({
      before: [
        {
          place: debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value }).place,
          file: total.value,
        },
      ],
      after: [],
    });
  });

  it("names both records of two files that swapped paths, and neither once each is repointed", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const deviationRecordsFile = createRepoPath(DEVIATION_RECORDS_FILE);
    assert(deviationRecordsFile.outcome === "ok");
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const renamed = new Map([
      [total.value, { basePath: basket.value, content: "unchanged" as const }],
      [basket.value, { basePath: total.value, content: "unchanged" as const }],
    ]);
    const held = [
      debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value }).record,
      deviationAt({ recordsFile: deviationRecordsFile.value, index: 0, file: total.value }).record,
    ];
    expect({
      before: recordsAtMovedPathsOf({
        records: [
          debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value }),
          deviationAt({ recordsFile: deviationRecordsFile.value, index: 0, file: total.value }),
        ],
        renamed,
        held,
      }),
      after: recordsAtMovedPathsOf({
        records: [
          debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: total.value }),
          deviationAt({ recordsFile: deviationRecordsFile.value, index: 0, file: basket.value }),
        ],
        renamed,
        held,
      }),
    }).toEqual({
      before: [
        {
          place: debtAt({ recordsFile: debtRecordsFile.value, index: 0, file: basket.value }).place,
          file: total.value,
        },
        {
          place: deviationAt({
            recordsFile: deviationRecordsFile.value,
            index: 0,
            file: total.value,
          }).place,
          file: basket.value,
        },
      ],
      after: [],
    });
  });
});

describe("movedPathRefusalsOf", () => {
  it("refuses each record held at a moved path, naming the path it moved to", () => {
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const debtOnBasket: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...DEBT_ON_BASKET, file: basket.value },
    };

    const movedPathRefusals = movedPathRefusalsOf({
      moved: [{ place: debtOnBasket.place, file: movedBasket.value }],
    });

    expect(movedPathRefusals).toEqual([
      {
        place: debtOnBasket.place,
        refusals: [{ kind: "held-at-moved-path", movedTo: movedBasket.value }],
      },
    ]);
  });
});
