import { assert, describe, expect, it } from "vitest";

import type { Check, Recipe, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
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
import type { ResolvedSite } from "./record-reach.ts";
import {
  answeredAt,
  answeredByPlaceOf,
  placedInRecordOrder,
  createRecordsByPlace,
  mapSitesToReachingRecords,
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

const MOCK_CALL_CHECK: Check = {
  name: "mock-call",
  symptom: MOCKED,
  page: "module-or-global-patched/mock-call.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const ADAPTER = "src/adapters/ids.ts";

const OTHER_ADAPTER = "src/adapters/files.ts";

const DOMAIN = "src/domain/order.ts";

const RECORDS_FILE = "hone-records/debt/claimed-type.json";

const createPlacedRecord = (request: {
  readonly recordsFile: RepoPath;
  readonly record: HoneRecord;
  readonly index: number;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: request.index },
  record: request.record,
});

const createDebt = (request: {
  readonly recordsFile: RepoPath;
  readonly file: RepoPath;
  readonly index: number;
  readonly reach: SymptomReach;
}): PlacedRecord =>
  createPlacedRecord({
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

const createSite = (request: {
  readonly file: RepoPath;
  readonly symptom: SymptomAddress;
  readonly check: Check;
  readonly recipes: readonly Recipe[];
}): ResolvedSite => ({ ...request, specifics: {} });

const createCastSite = (request: { readonly file: RepoPath }): ResolvedSite =>
  createSite({
    file: request.file,
    symptom: CLAIMED_TYPE,
    check: CAST_CHECK,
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
  const otherAdapterUuidLocation = createPlacedRecord({
    recordsFile,
    index: 0,
    record: { ...UUID_LOCATION, file: otherAdapter },
  });
  const dependency = createPlacedRecord({ recordsFile, index: 1, record: ZOD_DEPENDENCY });
  const adapterDebt = createDebt({ recordsFile, file: adapter, index: 2, reach: WHOLE_SYMPTOM });
  const adapterCastDebt = createDebt({
    recordsFile,
    file: adapter,
    index: 3,
    reach: { reaches: "one-check", check: CAST_CHECK },
  });
  const adapterNonNullDebt = createDebt({
    recordsFile,
    file: adapter,
    index: 4,
    reach: { reaches: "one-check", check: NON_NULL_CHECK },
  });
  const otherAdapterDebt = createDebt({
    recordsFile,
    file: otherAdapter,
    index: 5,
    reach: WHOLE_SYMPTOM,
  });
  const domainDebt = createDebt({ recordsFile, file: domain, index: 6, reach: WHOLE_SYMPTOM });
  const domainDeviation = createPlacedRecord({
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

describe("mapSitesToReachingRecords", () => {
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
    const byPlace = createRecordsByPlace({ records: placed.records });

    const reaching = mapSitesToReachingRecords({
      byPlace: byPlace,
      sites: [createCastSite({ file: adapter.value })],
    });

    expect(reaching).toEqual([placed.adapterDebt, placed.adapterCastDebt]);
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
    const byPlace = createRecordsByPlace({ records: placed.records });

    const reaching = mapSitesToReachingRecords({
      byPlace: byPlace,
      sites: [
        createSite({
          file: otherAdapter.value,
          symptom: OUTSIDE_IMPORT,
          check: IMPORT_CHECK,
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
    const byPlace = createRecordsByPlace({ records: placed.records });

    const reaching = mapSitesToReachingRecords({
      byPlace: byPlace,
      sites: [
        createSite({
          file: domain.value,
          symptom: MOCKED,
          check: MOCK_CALL_CHECK,
          recipes: [STUB_WITH_VIFN],
        }),
      ],
    });

    expect(reaching).toEqual([placed.domainDeviation]);
  });

  it("gives a dependency record for a site that reports its dependency and whose symptom lists the dependency record", () => {
    const recordsFile = createRepoPath(RECORDS_FILE);
    assert(recordsFile.outcome === "ok");
    const manifest = createRepoPath("packages/orders/package.json");
    assert(manifest.outcome === "ok");
    const dependency = createPlacedRecord({
      recordsFile: recordsFile.value,
      index: 0,
      record: ZOD_DEPENDENCY,
    });
    const byPlace = createRecordsByPlace({ records: [dependency] });
    const symptom: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "dependency-without-a-record" };
    const site = createSite({
      file: manifest.value,
      symptom,
      check: {
        ...IMPORT_CHECK,
        name: "direct-dependencies",
        symptom,
        page: "dependency-without-a-record/direct-dependencies.md",
      },
      recipes: [
        {
          ruleSet: TOOL_RULE_SET,
          name: "dependency-record",
          title: "Dependency record",
          standing: "accepted",
          reason: { text: "A record names the native way weighed.", standing: "accepted" },
        },
      ],
    });

    const reaching = mapSitesToReachingRecords({
      byPlace,
      sites: [
        { ...site, specifics: { "outside-party": "zod" } },
        { ...site, specifics: { "outside-party": "valibot" } },
        { ...site, specifics: { "outside-party": "zod" }, recipes: [STUB_WITH_VIFN] },
      ],
    });

    expect(reaching).toEqual([dependency]);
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
    const byPlace = createRecordsByPlace({ records: placed.records });
    const castSite = createCastSite({ file: adapter.value });

    const reaching = mapSitesToReachingRecords({
      byPlace: byPlace,
      sites: [
        createCastSite({ file: otherAdapter.value }),
        castSite,
        createCastSite({ file: domain.value }),
        castSite,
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

    const retiredCheckLocation = createPlacedRecord({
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
    const byPlace = createRecordsByPlace({ records: [retiredCheckLocation] });

    const reaching = mapSitesToReachingRecords({
      byPlace,
      sites: [createCastSite({ file: domain.value })],
    });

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
    const byPlace = createRecordsByPlace({ records: placed.records });

    const reaching = mapSitesToReachingRecords({
      byPlace: byPlace,
      sites: [createCastSite({ file: readmeFile.value })],
    });

    expect(reaching).toEqual([]);
  });
});

describe("mapSitesToReachingRecords, a team's symptom sharing a name with one of Hone's", () => {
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
    const teamDebt = createPlacedRecord({
      recordsFile: recordsFile.value,
      index: 0,
      record: { ...TEAM_DEBT, file: adapter.value },
    });
    const teamCastDebt = createPlacedRecord({
      recordsFile: recordsFile.value,
      index: 1,
      record: { ...TEAM_CAST_DEBT, file: adapter.value },
    });
    const teamByPlace = createRecordsByPlace({ records: [teamDebt, teamCastDebt] });

    const reaching = mapSitesToReachingRecords({
      byPlace: teamByPlace,
      sites: [
        createSite({
          file: adapter.value,
          symptom: TEAM_CLAIMED_TYPE,
          check: TEAM_CAST_CHECK,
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
    const teamDebt = createPlacedRecord({
      recordsFile: recordsFile.value,
      index: 0,
      record: { ...TEAM_DEBT, file: adapter.value },
    });
    const teamCastDebt = createPlacedRecord({
      recordsFile: recordsFile.value,
      index: 1,
      record: { ...TEAM_CAST_DEBT, file: adapter.value },
    });
    const teamByPlace = createRecordsByPlace({ records: [teamDebt, teamCastDebt] });

    const reaching = mapSitesToReachingRecords({
      byPlace: teamByPlace,
      sites: [createCastSite({ file: adapter.value })],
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
    const byPlace = createRecordsByPlace({ records: placed.records });

    const reaching = mapSitesToReachingRecords({
      byPlace: byPlace,
      sites: [
        createSite({
          file: adapter.value,
          symptom: TEAM_CLAIMED_TYPE,
          check: TEAM_CAST_CHECK,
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
    const byPlace = createRecordsByPlace({ records: placed.records });

    const sites = [
      createSite({
        file: domain.value,
        symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "module-or-global-patched" },
        check: {
          ...MOCK_CALL_CHECK,
          symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "module-or-global-patched" },
        },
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

    const reaching = mapSitesToReachingRecords({ byPlace: byPlace, sites });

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
    const byPlace = createRecordsByPlace({ records: placed.records });

    const teamImport: SymptomAddress = {
      ruleSet: { name: ruleSetNameOf("acme") },
      name: "outside-import-past-a-boundary",
    };

    const reaching = mapSitesToReachingRecords({
      byPlace: byPlace,
      sites: [
        createSite({
          file: otherAdapter.value,
          symptom: teamImport,
          check: { ...IMPORT_CHECK, symptom: teamImport },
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
      byPlace: createRecordsByPlace({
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
