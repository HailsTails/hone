import { assert, describe, expect, it } from "vitest";

import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { PlacedRecord, Debt, AuthorisedLocation } from "../hone-records/hone-record.ts";
import {
  createCarriedJudgement,
  unmeasuredCarriedRecords,
  createUnmeasuredForfeitures,
} from "./records-unmeasured.ts";

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const FILE_A = "src/a.ts";

const STATED_DEBT = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "whole-symptom" },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const CARRIED_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: {
    binding: {},
    held: "carried",
    entry: { reason: "Kept." },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

describe("unmeasured records", () => {
  it("lists forfeiture unmeasured when the touched set is unmeasured and debt exists", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const statedDebt: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...STATED_DEBT, file: fileA.value },
    };
    const request: Parameters<typeof unmeasuredCarriedRecords>[0] = {
      records: [statedDebt],
      base: { measured: "yes", placements: [] },
      touched: { measured: "no", base: { state: "not-given" } },
    };

    const debtForfeiture = createUnmeasuredForfeitures(request);
    const carriedRecords = unmeasuredCarriedRecords(request);

    expect({ debtForfeiture, carriedRecords }).toEqual({
      debtForfeiture: [{ kind: "forfeiture-unmeasured", base: { state: "not-given" } }],
      carriedRecords: [],
    });
  });

  it("lists no forfeiture unmeasured when the touched set is unmeasured and no record is debt", () => {
    const locationsFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const location: PlacedRecord = {
      place: { file: locationsFile.value, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA.value },
    };

    const debtForfeiture = createUnmeasuredForfeitures({
      records: [location],
      touched: { measured: "no", base: { state: "not-given" } },
    });

    expect(debtForfeiture).toEqual([]);
  });

  it("lists import unmeasured when the base was not measured and a carried record exists, which still answers", () => {
    const claimedTypeFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const carriedLocation: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA.value },
    };
    const request: Parameters<typeof unmeasuredCarriedRecords>[0] = {
      records: [carriedLocation],
      base: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "main",
          failure: {
            kind: "git-failed",
            command: "git diff",
            fault: { kind: "parser-text", parser: "git", text: "fatal: not a tree object" },
          },
        },
      },
      touched: { measured: "yes", paths: new Set() },
    };

    const debtForfeiture = createUnmeasuredForfeitures(request);
    const carriedRecords = unmeasuredCarriedRecords(request);

    expect({ debtForfeiture, carriedRecords }).toEqual({
      debtForfeiture: [],
      carriedRecords: [
        {
          kind: "import-unmeasured",
          base: {
            state: "git-failed",
            revision: "main",
            failure: {
              kind: "git-failed",
              command: "git diff",
              fault: { kind: "parser-text", parser: "git", text: "fatal: not a tree object" },
            },
          },
        },
      ],
    });
  });

  it("lists both kinds of unmeasured debt independently", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedLocationsClaimedTypeFile = createRepoPath(
      "hone-records/authorised-locations/claimed-type.json",
    );
    assert(authorisedLocationsClaimedTypeFile.outcome === "ok");
    const statedDebt: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...STATED_DEBT, file: fileA.value },
    };
    const carriedLocation: PlacedRecord = {
      place: { file: authorisedLocationsClaimedTypeFile.value, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA.value },
    };
    const request: Parameters<typeof unmeasuredCarriedRecords>[0] = {
      records: [statedDebt, carriedLocation],
      base: { measured: "no", base: { state: "not-given" } },
      touched: { measured: "no", base: { state: "not-given" } },
    };

    const debtForfeiture = createUnmeasuredForfeitures(request);
    const carriedRecords = unmeasuredCarriedRecords(request);

    expect({ debtForfeiture, carriedRecords }).toEqual({
      debtForfeiture: [{ kind: "forfeiture-unmeasured", base: { state: "not-given" } }],
      carriedRecords: [{ kind: "import-unmeasured", base: { state: "not-given" } }],
    });
  });

  it("lists nothing when nothing needs the base, though neither was measured", () => {
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");
    const zodDependency: PlacedRecord = {
      place: { file: dependencyRecordsFile.value, index: 0 },
      record: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "hand-written parsing",
        whyNotEnough: "Each adapter would repeat its checks.",
      },
    };
    const request: Parameters<typeof unmeasuredCarriedRecords>[0] = {
      records: [zodDependency],
      base: { measured: "no", base: { state: "not-given" } },
      touched: { measured: "no", base: { state: "not-given" } },
    };

    const debtForfeiture = createUnmeasuredForfeitures(request);
    const carriedRecords = unmeasuredCarriedRecords(request);

    expect({ debtForfeiture, carriedRecords }).toEqual({
      debtForfeiture: [],
      carriedRecords: [],
    });
  });

  it("lists nothing when forfeiture is measured elsewhere and the base was measured", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedLocationsClaimedTypeFile = createRepoPath(
      "hone-records/authorised-locations/claimed-type.json",
    );
    assert(authorisedLocationsClaimedTypeFile.outcome === "ok");
    const statedDebt: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...STATED_DEBT, file: fileA.value },
    };
    const carriedLocation: PlacedRecord = {
      place: { file: authorisedLocationsClaimedTypeFile.value, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA.value },
    };
    const request: Parameters<typeof unmeasuredCarriedRecords>[0] = {
      records: [statedDebt, carriedLocation],
      base: { measured: "yes", placements: [] },
      touched: { measured: "elsewhere" },
    };

    const debtForfeiture = createUnmeasuredForfeitures(request);
    const carriedRecords = unmeasuredCarriedRecords(request);

    expect({ debtForfeiture, carriedRecords }).toEqual({
      debtForfeiture: [],
      carriedRecords: [],
    });
  });

  it("lists nothing for a carried record when forfeiture is left to another run, though the base was not measured", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const authorisedLocationsClaimedTypeFile = createRepoPath(
      "hone-records/authorised-locations/claimed-type.json",
    );
    assert(authorisedLocationsClaimedTypeFile.outcome === "ok");
    const statedDebt: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...STATED_DEBT, file: fileA.value },
    };
    const carriedLocation: PlacedRecord = {
      place: { file: authorisedLocationsClaimedTypeFile.value, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA.value },
    };
    const request: Parameters<typeof unmeasuredCarriedRecords>[0] = {
      records: [statedDebt, carriedLocation],
      base: { measured: "no", base: { state: "not-given" } },
      touched: { measured: "elsewhere" },
    };

    const debtForfeiture = createUnmeasuredForfeitures(request);
    const carriedRecords = unmeasuredCarriedRecords(request);

    expect({ debtForfeiture, carriedRecords }).toEqual({
      debtForfeiture: [],
      carriedRecords: [],
    });
  });

  it("still lists import unmeasured when forfeiture is left to another run and the base was given but cannot be read", () => {
    const claimedTypeFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const carriedLocation: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA.value },
    };
    const gitFailed = {
      state: "git-failed",
      revision: "origin/main",
      failure: {
        kind: "git-failed",
        command: "git diff",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
      },
    } as const;
    const request: Parameters<typeof unmeasuredCarriedRecords>[0] = {
      records: [carriedLocation],
      base: { measured: "no", base: gitFailed },
      touched: { measured: "elsewhere" },
    };

    const debtForfeiture = createUnmeasuredForfeitures(request);
    const carriedRecords = unmeasuredCarriedRecords(request);

    expect({ debtForfeiture, carriedRecords }).toEqual({
      debtForfeiture: [],
      carriedRecords: [{ kind: "import-unmeasured", base: gitFailed }],
    });
  });
});

describe("createCarriedJudgement", () => {
  const NOT_GIVEN = { measured: "no", base: { state: "not-given" } } as const;

  const ELSEWHERE = { measured: "elsewhere" } as const;

  const THIS_RUN: TouchedSet = { measured: "yes", paths: new Set() };

  it("says nothing-carried when no record is carried, whatever the base", () => {
    const paths = everyOk({
      entries: ["hone-records/debt/claimed-type.json", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, fileA] = paths.value;
    const statedDebt: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: { ...STATED_DEBT, file: fileA },
    };

    const judgement = createCarriedJudgement({
      records: [statedDebt],
      base: NOT_GIVEN,
      touched: THIS_RUN,
    });

    expect(judgement).toEqual({ judgement: "nothing-carried" });
  });

  it("says judged when the base was measured, whatever forfeiture does", () => {
    const paths = everyOk({
      entries: ["hone-records/authorised-locations/claimed-type.json", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, fileA] = paths.value;
    const carriedLocation: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA },
    };

    const judgement = createCarriedJudgement({
      records: [carriedLocation],
      base: { measured: "yes", placements: [] },
      touched: ELSEWHERE,
    });

    expect(judgement).toEqual({ judgement: "judged" });
  });

  it("says unmeasured, naming the base, when carried records exist and no base was given while forfeiture is assessed in this run", () => {
    const paths = everyOk({
      entries: ["hone-records/authorised-locations/claimed-type.json", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, fileA] = paths.value;
    const carriedLocation: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA },
    };

    const judgement = createCarriedJudgement({
      records: [carriedLocation],
      base: NOT_GIVEN,
      touched: THIS_RUN,
    });

    expect(judgement).toEqual({ judgement: "unmeasured", base: { state: "not-given" } });
  });

  it("says left-elsewhere, counting the carried records, only when no base was given and forfeiture is left to another run", () => {
    const paths = everyOk({
      entries: ["hone-records/authorised-locations/claimed-type.json", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, fileA] = paths.value;
    const carriedLocation: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: { ...CARRIED_LOCATION, file: fileA },
    };

    const judgement = createCarriedJudgement({
      records: [carriedLocation],
      base: NOT_GIVEN,
      touched: ELSEWHERE,
    });

    expect(judgement).toEqual({ judgement: "left-elsewhere", carried: 1 });
  });
});
