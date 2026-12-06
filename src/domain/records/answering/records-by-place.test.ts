import { describe, expect, it } from "vitest";

import type { Check, Recipe, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { RuleSetIdentity } from "../../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type { HoneRecord, PlacedRecord, SymptomReach } from "../hone-records/hone-record.ts";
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

const ADAPTER = repoPathOf("src/adapters/ids.ts");

const OTHER_ADAPTER = repoPathOf("src/adapters/files.ts");

const DOMAIN = repoPathOf("src/domain/order.ts");

const RECORDS_FILE = repoPathOf("hone-records/debt/claimed-type.json");

const placedOf = (request: {
  readonly record: HoneRecord;
  readonly index: number;
}): PlacedRecord => ({
  place: { file: RECORDS_FILE, index: request.index },
  record: request.record,
});

const debtAt = (request: {
  readonly file: RepoPath;
  readonly index: number;
  readonly reach: SymptomReach;
}): PlacedRecord =>
  placedOf({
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

const OTHER_ADAPTER_UUID_LOCATION = placedOf({
  index: 0,
  record: {
    kind: "authorised-location",
    symptom: OUTSIDE_IMPORT,
    reach: { reaches: "one-check", check: IMPORT_CHECK },
    file: OTHER_ADAPTER,
    holding: {
      binding: { "outside-party": { kind: "package", dependency: "uuid" } },
      held: "carried",
      entry: { reason: "uuid stays here." },
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
    },
  },
});

const DEPENDENCY = placedOf({
  index: 1,
  record: {
    kind: "dependency-record",
    dependency: "zod",
    nativeWay: "hand-written parsing",
    whyNotEnough: "Each adapter would repeat its checks.",
  },
});

const ADAPTER_DEBT = debtAt({ file: ADAPTER, index: 2, reach: WHOLE_SYMPTOM });

const ADAPTER_CAST_DEBT = debtAt({
  file: ADAPTER,
  index: 3,
  reach: { reaches: "one-check", check: CAST_CHECK },
});

const ADAPTER_NON_NULL_DEBT = debtAt({
  file: ADAPTER,
  index: 4,
  reach: { reaches: "one-check", check: NON_NULL_CHECK },
});

const OTHER_ADAPTER_DEBT = debtAt({ file: OTHER_ADAPTER, index: 5, reach: WHOLE_SYMPTOM });

const DOMAIN_DEBT = debtAt({ file: DOMAIN, index: 6, reach: WHOLE_SYMPTOM });

const DOMAIN_DEVIATION = placedOf({
  index: 7,
  record: {
    kind: "deviation",
    recipe: STUB_WITH_VIFN,
    file: DOMAIN,
    reasonFails: "The clock has no port yet.",
    evidence: "src/domain/order.ts:3",
    ruleHolds: "The stub stays in the test.",
  },
});

const RECORDS = [
  DOMAIN_DEBT,
  ADAPTER_NON_NULL_DEBT,
  ADAPTER_DEBT,
  DEPENDENCY,
  DOMAIN_DEVIATION,
  OTHER_ADAPTER_UUID_LOCATION,
  ADAPTER_CAST_DEBT,
  OTHER_ADAPTER_DEBT,
];

const BY_PLACE = recordsByPlaceOf({ records: RECORDS });

describe("recordsReachingSites", () => {
  it("gives the records at the site's file that reach its symptom or its check, in record order", () => {
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [castSiteAt({ file: ADAPTER })],
    });

    expect(reaching).toEqual([ADAPTER_DEBT, ADAPTER_CAST_DEBT]);
  });

  it("gives only the records reaching the whole symptom for a site with no check", () => {
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [
        siteAt({ file: ADAPTER, symptom: CLAIMED_TYPE, check: { found: "none" }, recipes: [] }),
      ],
    });

    expect(reaching).toEqual([ADAPTER_DEBT]);
  });

  it("gives an authorised location bound to an outside party for a site of its check at its file", () => {
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [
        siteAt({
          file: OTHER_ADAPTER,
          symptom: OUTSIDE_IMPORT,
          check: { found: "check", check: IMPORT_CHECK },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([OTHER_ADAPTER_UUID_LOCATION]);
  });

  it("gives a deviation for a site whose symptom lists its recipe", () => {
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [
        siteAt({
          file: DOMAIN,
          symptom: MOCKED,
          check: { found: "none" },
          recipes: [STUB_WITH_VIFN],
        }),
      ],
    });

    expect(reaching).toEqual([DOMAIN_DEVIATION]);
  });

  it("gives each record once, in record order, across sites", () => {
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [
        castSiteAt({ file: OTHER_ADAPTER }),
        castSiteAt({ file: ADAPTER }),
        castSiteAt({ file: DOMAIN }),
        castSiteAt({ file: ADAPTER }),
      ],
    });

    expect(reaching).toEqual([DOMAIN_DEBT, ADAPTER_DEBT, ADAPTER_CAST_DEBT, OTHER_ADAPTER_DEBT]);
  });

  it("gives nothing for a site of an authorised location whose check the catalogue does not know", () => {
    const retiredCheckLocation = placedOf({
      index: 0,
      record: {
        kind: "authorised-location",
        symptom: CLAIMED_TYPE,
        reach: { reaches: "unknown-check", check: "retired-casts" },
        file: DOMAIN,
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

    const reaching = recordsReachingSites({ byPlace, sites: [castSiteAt({ file: DOMAIN })] });

    expect(reaching).toEqual([]);
  });

  it("gives nothing for a file no record is placed at", () => {
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [castSiteAt({ file: repoPathOf("README.md") })],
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

  const TEAM_DEBT = placedOf({
    index: 0,
    record: {
      kind: "debt",
      symptom: TEAM_CLAIMED_TYPE,
      reach: WHOLE_SYMPTOM,
      file: ADAPTER,
      holding: { held: "stated" },
    },
  });

  const TEAM_CAST_DEBT = placedOf({
    index: 1,
    record: {
      kind: "debt",
      symptom: TEAM_CLAIMED_TYPE,
      reach: { reaches: "one-check", check: TEAM_CAST_CHECK },
      file: ADAPTER,
      holding: { held: "stated" },
    },
  });

  const TEAM_BY_PLACE = recordsByPlaceOf({ records: [TEAM_DEBT, TEAM_CAST_DEBT] });

  it("gives the team's records for a site of the team's symptom", () => {
    const reaching = recordsReachingSites({
      byPlace: TEAM_BY_PLACE,
      sites: [
        siteAt({
          file: ADAPTER,
          symptom: TEAM_CLAIMED_TYPE,
          check: { found: "check", check: TEAM_CAST_CHECK },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([TEAM_DEBT, TEAM_CAST_DEBT]);
  });

  it("gives none of the team's records for a site of Hone's symptom of the same name", () => {
    const reaching = recordsReachingSites({
      byPlace: TEAM_BY_PLACE,
      sites: [castSiteAt({ file: ADAPTER })],
    });

    expect(reaching).toEqual([]);
  });

  it("gives none of Hone's records for a site of the team's symptom of the same name", () => {
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [
        siteAt({
          file: ADAPTER,
          symptom: TEAM_CLAIMED_TYPE,
          check: { found: "check", check: TEAM_CAST_CHECK },
          recipes: [],
        }),
      ],
    });

    expect(reaching).toEqual([]);
  });

  it("gives no deviation from Hone's recipe for a site whose symptom lists a team's recipe of the same name", () => {
    const sites = [
      siteAt({
        file: DOMAIN,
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

    const reaching = recordsReachingSites({ byPlace: BY_PLACE, sites });

    expect(reaching).toEqual([]);
  });

  it("gives no authorised location of Hone's symptom for a site of the team's symptom of the same name", () => {
    const teamImport: SymptomAddress = {
      ruleSet: { name: ruleSetNameOf("acme") },
      name: "outside-import-past-a-boundary",
    };
    const reaching = recordsReachingSites({
      byPlace: BY_PLACE,
      sites: [
        siteAt({
          file: OTHER_ADAPTER,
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
    const ordered = placedInRecordOrder({
      byPlace: recordsByPlaceOf({ records: [DOMAIN_DEBT, DEPENDENCY, OTHER_ADAPTER_DEBT] }),
      records: [OTHER_ADAPTER_DEBT, ADAPTER_DEBT, DEPENDENCY, DOMAIN_DEBT],
    });

    expect(ordered).toEqual([DOMAIN_DEBT, DEPENDENCY, OTHER_ADAPTER_DEBT]);
  });
});

type AnsweredAtRow = {
  readonly file: RepoPath;
  readonly ruleSet: RuleSetIdentity;
  readonly symptom: string;
  readonly address: string;
  readonly expected: Holding;
};

describe("answeredAt", () => {
  const file = repoPathOf("src/a.ts");
  const other = repoPathOf("src/b.ts");
  const acme = { name: ruleSetNameOf("acme") };
  const byPlace = answeredByPlaceOf({
    answered: [
      { ruleSet: TOOL_RULE_SET, file, symptom: "claimed-type", check: "cast-expressions" },
      { ruleSet: TOOL_RULE_SET, file: other, symptom: "claimed-type" },
      { ruleSet: acme, file, symptom: "loop-keyword" },
    ],
  });

  it.each<AnsweredAtRow>([
    {
      file,
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "holds",
    },
    {
      file,
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#assertion",
      expected: "does-not-hold",
    },
    {
      file: other,
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#assertion",
      expected: "holds",
    },
    {
      file: repoPathOf("src/c.ts"),
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "does-not-hold",
    },
    {
      file,
      ruleSet: acme,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "does-not-hold",
    },
    {
      file,
      ruleSet: acme,
      symptom: "loop-keyword",
      address: "loop-keyword#loops",
      expected: "holds",
    },
    {
      file,
      ruleSet: TOOL_RULE_SET,
      symptom: "loop-keyword",
      address: "loop-keyword#loops",
      expected: "does-not-hold",
    },
  ])(
    "checks the answer for $address of $ruleSet in $file",
    ({ file, ruleSet, symptom, address, expected }) => {
      const holding = answeredAt({ byPlace, file, ruleSet, symptom, address });

      expect(holding).toBe(expected);
    },
  );
});
