import { assert, describe, expect, it } from "vitest";

import type { Check, Recipe, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { RuleSetIdentity } from "../../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type {
  AuthorisedLocation,
  Debt,
  DependencyRecord,
  Deviation,
  HoneRecord,
  PlacedRecord,
  SymptomReach,
} from "../hone-records/hone-record.ts";
import type { FoundCheck, Holding, ResolvedSite } from "./record-reach.ts";
import {
  answeredAt,
  answeredByPlaceOf,
  placedInRecordOrder,
  recordsByPlaceOf,
  recordsReachingSites,
} from "./records-by-place.ts";

const STUB_WITH_VIFN: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "stub-with-vi-fn",
  title: "Stub with vi.fn",
  standing: "accepted",
  reason: { text: "A stub states its answer.", standing: "accepted" },
};

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const OUTSIDE_IMPORT: SymptomAddress = {
  ruleSet: TOOL_RULE_SET,
  name: "outside-import-past-a-boundary",
};

const MOCKED: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "module-or-global-patched" };

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  clause: {
    ruleSet: TOOL_RULE_SET,
    discipline: disciplineIdOf("CD-2"),
    clause: clauseIdOf("cast-expressions"),
  },
  engines: [{ name: "eslint" }],
  forms: [],
  findingSpecifics: [],
};

const NON_NULL_CHECK: Check = { ...CAST_CHECK, name: "non-null-assertions" };

const ADAPTER = "src/adapters/ids.ts";

const OTHER_ADAPTER = "src/adapters/files.ts";

const DOMAIN = "src/domain/order.ts";

const RECORDS_FILE = "hone-records/debt/claimed-type.json";

const placedOf = (request: {
  readonly recordsFile: RepoPath;
  readonly record: HoneRecord;
  readonly index: number;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: request.index },
  record: request.record,
});

const debtAt = (request: {
  readonly recordsFile: RepoPath;
  readonly file: RepoPath;
  readonly index: number;
  readonly reach: SymptomReach;
}): PlacedRecord =>
  placedOf({
    recordsFile: request.recordsFile,
    index: request.index,
    record: {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: request.reach,
      file: request.file,
      holding: { held: "stated" },
    },
  });

const siteAt = (request: {
  readonly file: RepoPath;
  readonly symptom: SymptomAddress;
  readonly check: FoundCheck;
  readonly recipes: readonly Recipe[];
}): ResolvedSite => ({ ...request, specifics: {} });

const castSiteAt = (request: { readonly file: RepoPath }): ResolvedSite =>
  siteAt({
    file: request.file,
    symptom: CLAIMED_TYPE,
    check: { found: "check", check: CAST_CHECK },
    recipes: [],
  });

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const IMPORT_CHECK: Check = {
  name: "import-or-require",
  symptom: OUTSIDE_IMPORT,
  page: "outside-import-past-a-boundary/import-or-require.md",
  engines: [],
  forms: [],
  findingSpecifics: ["outside-party"],
};

const UUID_LOCATION = {
  kind: "authorised-location",
  symptom: OUTSIDE_IMPORT,
  reach: { reaches: "one-check", check: IMPORT_CHECK },
  holding: {
    binding: { "outside-party": { kind: "package", dependency: "uuid" } },
    held: "carried",
    entry: { reason: "uuid stays here." },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const ZOD_DEPENDENCY: DependencyRecord = {
  kind: "dependency-record",
  dependency: "zod",
  nativeWay: "hand-written parsing",
  whyNotEnough: "Each adapter would repeat its checks.",
};

const CLOCK_DEVIATION = {
  kind: "deviation",
  recipe: STUB_WITH_VIFN,
  reasonFails: "The clock has no port yet.",
  evidence: "src/domain/order.ts:3",
  ruleHolds: "The stub stays in the test.",
} satisfies Omit<Deviation, "file">;

const createPlacedRecords = (request: {
  readonly recordsFile: RepoPath;
  readonly adapter: RepoPath;
  readonly otherAdapter: RepoPath;
  readonly domain: RepoPath;
}) => {
  const { recordsFile, adapter, otherAdapter, domain } = request;
  const otherAdapterUuidLocation = placedOf({
    recordsFile,
    index: 0,
    record: { ...UUID_LOCATION, file: otherAdapter },
  });
  const dependency = placedOf({ recordsFile, index: 1, record: ZOD_DEPENDENCY });
  const adapterDebt = debtAt({ recordsFile, file: adapter, index: 2, reach: WHOLE_SYMPTOM });
  const adapterCastDebt = debtAt({
    recordsFile,
    file: adapter,
    index: 3,
    reach: { reaches: "one-check", check: CAST_CHECK },
  });
  const adapterNonNullDebt = debtAt({
    recordsFile,
    file: adapter,
    index: 4,
    reach: { reaches: "one-check", check: NON_NULL_CHECK },
  });
  const otherAdapterDebt = debtAt({
    recordsFile,
    file: otherAdapter,
    index: 5,
    reach: WHOLE_SYMPTOM,
  });
  const domainDebt = debtAt({ recordsFile, file: domain, index: 6, reach: WHOLE_SYMPTOM });
  const domainDeviation = placedOf({
    recordsFile,
    index: 7,
    record: { ...CLOCK_DEVIATION, file: domain },
  });
  return {
    otherAdapterUuidLocation,
    dependency,
    adapterDebt,
    adapterCastDebt,
    adapterNonNullDebt,
    otherAdapterDebt,
    domainDebt,
    domainDeviation,
    records: [
      domainDebt,
      adapterNonNullDebt,
      adapterDebt,
      dependency,
      domainDeviation,
      otherAdapterUuidLocation,
      adapterCastDebt,
      otherAdapterDebt,
    ],
  };
};

describe("recordsReachingSites", () => {
  it("gives the records at the site's file that reach its symptom or its check, in record order", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [castSiteAt({ file: adapter.value })],
    });

    expect(reaching).toEqual([placed.adapterDebt, placed.adapterCastDebt]);
  });

  it("gives only the records reaching the whole symptom for a site with no check", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [
        siteAt({
          file: adapter.value,
          symptom: CLAIMED_TYPE,
          check: { found: "none" },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([placed.adapterDebt]);
  });

  it("gives an authorised location bound to an outside party for a site of its check at its file", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [
        siteAt({
          file: otherAdapter.value,
          symptom: OUTSIDE_IMPORT,
          check: { found: "check", check: IMPORT_CHECK },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([placed.otherAdapterUuidLocation]);
  });

  it("gives a deviation for a site whose symptom lists its recipe", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [
        siteAt({
          file: domain.value,
          symptom: MOCKED,
          check: { found: "none" },
          recipes: [STUB_WITH_VIFN],
        }),
      ],
    });

    expect(reaching).toEqual([placed.domainDeviation]);
  });

  it("gives each record once, in record order, across sites", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [
        castSiteAt({ file: otherAdapter.value }),
        castSiteAt({ file: adapter.value }),
        castSiteAt({ file: domain.value }),
        castSiteAt({ file: adapter.value }),
      ],
    });

    expect(reaching).toEqual([
      placed.domainDebt,
      placed.adapterDebt,
      placed.adapterCastDebt,
      placed.otherAdapterDebt,
    ]);
  });

  it("gives nothing for a site of an authorised location whose check the catalogue does not know", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");

    const retiredCheckLocation = placedOf({
      recordsFile: recordsFile.value,
      index: 0,
      record: {
        kind: "authorised-location",
        symptom: CLAIMED_TYPE,
        reach: { reaches: "unknown-check", check: "retired-casts" },
        file: domain.value,
        holding: {
          binding: {},
          held: "carried",
          entry: { reason: "The cast stays here." },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
    const byPlace = recordsByPlaceOf({ records: [retiredCheckLocation] });

    const reaching = recordsReachingSites({ byPlace, sites: [castSiteAt({ file: domain.value })] });

    expect(reaching).toEqual([]);
  });

  it("gives nothing for a file no record is placed at", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const readmeFile = createRepoPath("README.md");
    assert(readmeFile.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [castSiteAt({ file: readmeFile.value })],
    });

    expect(reaching).toEqual([]);
  });
});

describe("recordsReachingSites, a team's symptom sharing a name with one of Hone's", () => {
  const TEAM_CLAIMED_TYPE: SymptomAddress = {
    ruleSet: { name: ruleSetNameOf("acme") },
    name: "claimed-type",
  };

  const TEAM_CAST_CHECK: Check = { ...CAST_CHECK, symptom: TEAM_CLAIMED_TYPE };

  const TEAM_DEBT = {
    kind: "debt",
    symptom: TEAM_CLAIMED_TYPE,
    reach: WHOLE_SYMPTOM,
    holding: { held: "stated" },
  } satisfies Omit<Debt, "file">;

  const TEAM_CAST_DEBT = {
    kind: "debt",
    symptom: TEAM_CLAIMED_TYPE,
    reach: { reaches: "one-check", check: TEAM_CAST_CHECK },
    holding: { held: "stated" },
  } satisfies Omit<Debt, "file">;

  it("gives the team's records for a site of the team's symptom", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const teamDebt = placedOf({
      recordsFile: recordsFile.value,
      index: 0,
      record: { ...TEAM_DEBT, file: adapter.value },
    });
    const teamCastDebt = placedOf({
      recordsFile: recordsFile.value,
      index: 1,
      record: { ...TEAM_CAST_DEBT, file: adapter.value },
    });
    const teamByPlace = recordsByPlaceOf({ records: [teamDebt, teamCastDebt] });

    const reaching = recordsReachingSites({
      byPlace: teamByPlace,
      sites: [
        siteAt({
          file: adapter.value,
          symptom: TEAM_CLAIMED_TYPE,
          check: { found: "check", check: TEAM_CAST_CHECK },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([teamDebt, teamCastDebt]);
  });

  it("gives none of the team's records for a site of Hone's symptom of the same name", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const teamDebt = placedOf({
      recordsFile: recordsFile.value,
      index: 0,
      record: { ...TEAM_DEBT, file: adapter.value },
    });
    const teamCastDebt = placedOf({
      recordsFile: recordsFile.value,
      index: 1,
      record: { ...TEAM_CAST_DEBT, file: adapter.value },
    });
    const teamByPlace = recordsByPlaceOf({ records: [teamDebt, teamCastDebt] });

    const reaching = recordsReachingSites({
      byPlace: teamByPlace,
      sites: [castSiteAt({ file: adapter.value })],
    });

    expect(reaching).toEqual([]);
  });

  it("gives none of Hone's records for a site of the team's symptom of the same name", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [
        siteAt({
          file: adapter.value,
          symptom: TEAM_CLAIMED_TYPE,
          check: { found: "check", check: TEAM_CAST_CHECK },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([]);
  });

  it("gives no deviation from Hone's recipe for a site whose symptom lists a team's recipe of the same name", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const sites = [
      siteAt({
        file: domain.value,
        symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "module-or-global-patched" },
        check: { found: "none" },
        recipes: [
          {
            ruleSet: { name: ruleSetNameOf("acme") },
            name: "stub-with-vi-fn",
            title: "Stub with vi.fn",
            standing: "accepted",
            reason: { text: "A stub states its answer.", standing: "accepted" },
          },
        ],
      }),
    ];

    const reaching = recordsReachingSites({ byPlace: byPlace, sites });

    expect(reaching).toEqual([]);
  });

  it("gives no authorised location of Hone's symptom for a site of the team's symptom of the same name", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const byPlace = recordsByPlaceOf({ records: placed.records });

    const teamImport: SymptomAddress = {
      ruleSet: { name: ruleSetNameOf("acme") },
      name: "outside-import-past-a-boundary",
    };
    const reaching = recordsReachingSites({
      byPlace: byPlace,
      sites: [
        siteAt({
          file: otherAdapter.value,
          symptom: teamImport,
          check: { found: "check", check: { ...IMPORT_CHECK, symptom: teamImport } },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([]);
  });
});

describe("placedInRecordOrder", () => {
  it("orders records by record order and leaves out records the index was not built from", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherAdapter = createRepoPath(OTHER_ADAPTER);
    assert(otherAdapter.outcome === "ok");
    const domain = createRepoPath(DOMAIN);
    assert(domain.outcome === "ok");
    const placed = createPlacedRecords({
      recordsFile: recordsFile.value,
      adapter: adapter.value,
      otherAdapter: otherAdapter.value,
      domain: domain.value,
    });
    const ordered = placedInRecordOrder({
      byPlace: recordsByPlaceOf({
        records: [placed.domainDebt, placed.dependency, placed.otherAdapterDebt],
      }),
      records: [placed.otherAdapterDebt, placed.adapterDebt, placed.dependency, placed.domainDebt],
    });

    expect(ordered).toEqual([placed.domainDebt, placed.dependency, placed.otherAdapterDebt]);
  });
});

describe("answeredAt", () => {
  const acme = { name: ruleSetNameOf("acme") };

  it.each([
    {
      file: "src/a.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "holds",
    },
    {
      file: "src/a.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#assertion",
      expected: "does-not-hold",
    },
    {
      file: "src/b.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#assertion",
      expected: "holds",
    },
    {
      file: "src/c.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "does-not-hold",
    },
    {
      file: "src/a.ts",
      ruleSet: acme,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "does-not-hold",
    },
    {
      file: "src/a.ts",
      ruleSet: acme,
      symptom: "loop-keyword",
      address: "loop-keyword#loops",
      expected: "holds",
    },
    {
      file: "src/a.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "loop-keyword",
      address: "loop-keyword#loops",
      expected: "does-not-hold",
    },
  ] as const)(
    "checks the answer for $address of $ruleSet in $file",
    ({ file, ruleSet, symptom, address, expected }) => {
      const aFile = createRepoPath("src/a.ts");
      assert(aFile.outcome === "ok");
      const bFile = createRepoPath("src/b.ts");
      assert(bFile.outcome === "ok");
      const answeredFile = createRepoPath(file);
      assert(answeredFile.outcome === "ok");
      const byPlace = answeredByPlaceOf({
        answered: [
          {
            ruleSet: TOOL_RULE_SET,
            file: aFile.value,
            symptom: "claimed-type",
            check: "cast-expressions",
          },
          { ruleSet: TOOL_RULE_SET, file: bFile.value, symptom: "claimed-type" },
          { ruleSet: acme, file: aFile.value, symptom: "loop-keyword" },
        ],
      });

      const holding = answeredAt({ byPlace, file: answeredFile.value, ruleSet, symptom, address });

      expect(holding).toBe(expected);
    },
  );
});
