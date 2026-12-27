import { assert, describe, expect, it } from "vitest";

import { createRuleContent, type HeldCheck } from "../../language-layer/rule-content.ts";
import type { ReportedParty } from "../../language-layer/specifics.ts";
import type {
  Case,
  Check,
  Recipe,
  Symptom,
  SymptomAddress,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { WhyChain } from "../why-chain.ts";
import type {
  AuthorisedLocation,
  AuthorisedLocationLack,
  Carried,
  Debt,
  HoneRecord,
  OutsideParty,
  SymptomReach,
} from "./hone-record.ts";
import {
  createResolvedSite,
  type Holding,
  holdsAt,
  mapRecordToAnsweredFiles,
  mapSiteToLackingSpecifics,
  mapSiteToUnreportedSpecifics,
  listReachedPlaces,
} from "./record-reach.ts";

const CAUSAL_WHY_CHAIN: WhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootEvidence:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const ADAPTER_PER_OUTSIDE_PARTY: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "adapter-per-outside-party",
  title: "Adapter per outside party",
  standing: "accepted",
  reason: { text: "One adapter holds each outside party.", standing: "accepted" },
};

const STUB_WITH_VIFN: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "stub-with-vi-fn",
  title: "Stub with vi.fn",
  standing: "accepted",
  reason: { text: "A stub states its answer.", standing: "accepted" },
};

const OUTSIDE_IMPORT: SymptomAddress = {
  ruleSet: TOOL_RULE_SET,
  name: "outside-import-past-a-boundary",
};

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const DOUBLE_WITH_A_BODY: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "double-with-a-body" };

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [],
};

const OUTSIDE_IMPORT_SYMPTOM: Symptom = {
  ...OUTSIDE_IMPORT,
  title: "Outside import past a boundary",
  seen: "A package imported outside its adapter.",
  mayIndicate: [],
  breachUsuallySits: "in the importing file",
  recipes: [],
  correctUses: [
    { situation: "the adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["outside-party"] },
  ],
};
const CLAIMED_TYPE_SYMPTOM: Symptom = {
  ...CLAIMED_TYPE,
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [],
  breachUsuallySits: "in the declaration",
  recipes: [],
  correctUses: [
    { situation: "the adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["target-type"] },
  ],
};
const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [GIVES_A_VALUE_ITS_TYPE],
  recipes: [ADAPTER_PER_OUTSIDE_PARTY, STUB_WITH_VIFN],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [OUTSIDE_IMPORT_SYMPTOM, CLAIMED_TYPE_SYMPTOM],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [{ outsideDependency: "lodash" }],
};
const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});

const ADAPTER = "src/adapters/stripe-webhook.ts";

const OTHER_FILE = "src/orders/charge-order.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const NON_NULL_CHECK: Check = {
  name: "non-null-assertions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/non-null-assertions.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const IMPORT_CHECK: Check = {
  name: "import-or-require",
  symptom: OUTSIDE_IMPORT,
  page: "outside-import-past-a-boundary/import-or-require.md",
  engines: [],
  forms: [],
  findingSpecifics: ["outside-party"],
};

const DOUBLE_CHECK: Check = {
  name: "function-double",
  symptom: DOUBLE_WITH_A_BODY,
  page: "double-with-a-body/function-double.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const createDebt = (paths: { readonly adapter: RepoPath }): Debt => ({
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: WHOLE_SYMPTOM,
  file: paths.adapter,
  holding: { held: "stated" },
});

const createCastDebt = (paths: { readonly adapter: RepoPath }): Debt => ({
  ...createDebt(paths),
  reach: { reaches: "one-check", check: CAST_CHECK },
});

const createCastLocation = (paths: { readonly adapter: RepoPath }): AuthorisedLocation => ({
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  file: paths.adapter,
  holding: {
    binding: {},
    held: "carried",
    entry: { reason: "Kept." },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
});

const createUnknownCheckLocation = (paths: { readonly adapter: RepoPath }): AuthorisedLocation => ({
  ...createCastLocation(paths),
  reach: { reaches: "unknown-check", check: "cast-expressions-old" },
});

const createCastLocationOffTheCatalogue = (paths: {
  readonly adapter: RepoPath;
}): AuthorisedLocation => ({
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  file: paths.adapter,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
});

const CARRIED_HOLDING: Carried<AuthorisedLocationLack> = {
  held: "carried",
  entry: {},
  lacks: ["case", "owes", "whyChain"],
  standing: { judgement: "unjudged", cause: "base-not-measured" },
};

const createImportLocation = (paths: { readonly adapter: RepoPath }): AuthorisedLocation => ({
  ...createCastLocationOffTheCatalogue(paths),
  symptom: OUTSIDE_IMPORT,
  reach: { reaches: "one-check", check: IMPORT_CHECK },
  holding: {
    ...CARRIED_HOLDING,
    binding: { "outside-party": { kind: "package", dependency: "zod" } },
  },
});

const createDeviation = (paths: { readonly adapter: RepoPath }) =>
  ({
    kind: "deviation",
    recipe: STUB_WITH_VIFN,
    file: paths.adapter,
    reasonFails: "The answers depend on earlier calls.",
    evidence: "Line 40.",
    ruleHolds: "Each answer is written out.",
  }) satisfies HoneRecord;

const createAdapterDeviation = (paths: { readonly adapter: RepoPath }): HoneRecord => ({
  ...createDeviation(paths),
  recipe: ADAPTER_PER_OUTSIDE_PARTY,
});

type PartyRow = { readonly party: OutsideParty; readonly specifier: ReportedParty };

type HoldingRow = {
  readonly specifier: string;
  readonly recordParty: string;
  readonly holding: Holding;
};

type CheckRow = { readonly check: Check };

describe("holdsAt, debt and authorised locations", () => {
  it.each([
    { kind: "debt", recordOver: createCastDebt },
    { kind: "authorised-location", recordOver: createCastLocation },
    { kind: "authorised-location", recordOver: createCastLocationOffTheCatalogue },
  ] as const)(
    "holds a $kind on its check at its exact file, whatever it claims beyond that",
    ({ recordOver }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const record = recordOver({ adapter: adapter.value });
      const site = {
        check: CAST_CHECK,
        file: adapter.value,
        specifics: {},
        recipes: [],
      };

      const holding = holdsAt({ record, site, content: CONTENT });

      expect(holding).toBe("holds");
    },
  );

  it("holds a debt recorded on a strictness check's config before findings named the root that reached it, over a finding that now reports referenced-from", () => {
    const appConfig = createRepoPath("packages/web/tsconfig.app.json");
    const rootConfig = createRepoPath("packages/web/tsconfig.json");
    assert(appConfig.outcome === "ok");
    assert(rootConfig.outcome === "ok");
    const strictnessWeakened: SymptomAddress = {
      ruleSet: TOOL_RULE_SET,
      name: "strictness-weakened",
    };
    const strictCheck: Check = {
      name: "strict",
      symptom: strictnessWeakened,
      page: "strictness-weakened/strict.md",
      engines: [],
      forms: [{ name: "unresolved-reference", fix: "Point each reference at a config." }],
      findingSpecifics: ["referenced-from"],
    };
    const record: Debt = {
      kind: "debt",
      symptom: strictnessWeakened,
      reach: { reaches: "one-check", check: strictCheck },
      file: appConfig.value,
      holding: { held: "stated" },
    };
    const site = {
      check: strictCheck,
      file: appConfig.value,
      specifics: { "referenced-from": rootConfig.value },
      recipes: [],
    };

    const holding = holdsAt({ record, site, content: CONTENT });

    expect(holding).toBe("holds");
  });

  it.each([
    { kind: "debt", recordOver: createDebt },
    { kind: "authorised-location", recordOver: createCastLocation },
  ] as const)("does not hold a $kind on another symptom at its file", ({ recordOver }) => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const record = recordOver({ adapter: adapter.value });
    const site = {
      check: DOUBLE_CHECK,
      file: adapter.value,
      specifics: {},
      recipes: [STUB_WITH_VIFN],
    };

    const holding = holdsAt({ record, site, content: CONTENT });

    expect(holding).toBe("does-not-hold");
  });

  it.each([
    { kind: "debt", recordOver: createDebt, file: OTHER_FILE },
    { kind: "authorised-location", recordOver: createCastLocation, file: OTHER_FILE },
    { kind: "debt", recordOver: createDebt, file: "src/adapters/stripe-webhook.ts.bak" },
    {
      kind: "authorised-location",
      recordOver: createCastLocation,
      file: "src/adapters/stripe-webhook.ts/inner.ts",
    },
  ] as const)(
    "does not hold a $kind at $file, since its file never widens to a folder or a prefix",
    ({ recordOver, file }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const siteFile = createRepoPath(file);
      assert(siteFile.outcome === "ok");
      const record = recordOver({ adapter: adapter.value });
      const site = {
        check: CAST_CHECK,
        file: siteFile.value,
        specifics: {},
        recipes: [],
      };

      const holding = holdsAt({ record, site, content: CONTENT });

      expect(holding).toBe("does-not-hold");
    },
  );

  it("holds debt over a finding raised by an import of a named ban, since a ban never refuses debt", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: IMPORT_CHECK,
      file: adapter.value,
      specifics: { "outside-party": "lodash" },
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: { ...createDebt({ adapter: adapter.value }), symptom: OUTSIDE_IMPORT },
      site,
      content: CONTENT,
    });

    expect(holding).toBe("holds");
  });
});

describe("holdsAt, a team's symptom sharing a name with one of Hone's", () => {
  it("does not hold Hone's debt over the team's symptom of the same name", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const acme = { name: name.value };
    const site = {
      check: { ...CAST_CHECK, symptom: { ...CLAIMED_TYPE, ruleSet: acme } },
      file: adapter.value,
      specifics: {},
      recipes: [],
    };

    const holding = holdsAt({
      record: createDebt({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it("holds the team's debt over the team's own symptom", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const acme = { name: name.value };
    const symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const site = {
      check: { ...CAST_CHECK, symptom },
      symptom,
      file: adapter.value,
      specifics: {},
      recipes: [],
    };

    const holding = holdsAt({
      record: { ...createDebt({ adapter: adapter.value }), symptom },
      site,
      content: CONTENT,
    });

    expect(holding).toBe("holds");
  });

  it("does not hold Hone's authorised location bound to an outside party over the team's symptom of the same name", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const acme = { name: name.value };
    const site = {
      check: { ...IMPORT_CHECK, symptom: { ...OUTSIDE_IMPORT, ruleSet: acme } },
      file: adapter.value,
      specifics: { "outside-party": "zod" },
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: createImportLocation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });
});

describe("holdsAt, deviations", () => {
  it("holds a deviation at its file on a symptom whose recipes include its recipe", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: DOUBLE_CHECK,
      file: adapter.value,
      specifics: {},
      recipes: [STUB_WITH_VIFN],
    };

    const holding = holdsAt({
      record: createDeviation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("holds");
  });

  it("does not hold a deviation on a symptom whose recipes do not include its recipe", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: CAST_CHECK,
      file: adapter.value,
      specifics: {},
      recipes: [],
    };

    const holding = holdsAt({
      record: createDeviation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it("does not hold Hone's deviation on a symptom whose recipes include only a team's recipe of the same name", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const acme = { name: name.value };
    const site = {
      check: { ...DOUBLE_CHECK, symptom: { ...DOUBLE_WITH_A_BODY, ruleSet: acme } },
      file: adapter.value,
      specifics: {},
      recipes: [{ ...STUB_WITH_VIFN, ruleSet: acme }],
    };

    const holding = holdsAt({
      record: createDeviation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it("does not hold a deviation at another file", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const site = {
      check: DOUBLE_CHECK,
      file: otherFile.value,
      specifics: {},
      recipes: [STUB_WITH_VIFN],
    };

    const holding = holdsAt({
      record: createDeviation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it("holds a deviation over a finding raised by an import of a dependency that is not banned", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: IMPORT_CHECK,
      file: adapter.value,
      specifics: { "outside-party": "uuid" },
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: createAdapterDeviation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("holds");
  });

  it.each([
    { specifier: "lodash" },
    { specifier: "lodash/fp" },
    { specifier: "npm:lodash@4" },
    { specifier: "LODASH" },
  ])(
    "does not hold a deviation over a finding raised by an import of $specifier, since no deviation makes a named ban correct",
    ({ specifier }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const site = {
        check: IMPORT_CHECK,
        file: adapter.value,
        specifics: { "outside-party": specifier },
        recipes: [ADAPTER_PER_OUTSIDE_PARTY],
      };

      const holding = holdsAt({
        record: createAdapterDeviation({ adapter: adapter.value }),
        site,
        content: CONTENT,
      });

      expect(holding).toBe("does-not-hold");
    },
  );

  it("does not hold a deviation over a check that names an outside party when the finding does not report it, since it may be a named ban", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: IMPORT_CHECK,
      file: adapter.value,
      specifics: {},
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: createAdapterDeviation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it("holds a deviation over a check that names no outside party", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: {
        name: "new-expression",
        symptom: { ruleSet: TOOL_RULE_SET, name: "library-class-built-in-place" },
        page: "library-class-built-in-place/new-expression.md",
        engines: [],
        forms: [],
        findingSpecifics: [],
      } satisfies Check,
      file: adapter.value,
      specifics: {},
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: createAdapterDeviation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("holds");
  });
});

describe("holdsAt, an authorised location bound to an outside party", () => {
  it.each<PartyRow>([
    { party: { kind: "package", dependency: "zod" }, specifier: "zod" },
    { party: { kind: "package", dependency: "zod" }, specifier: "zod/v4" },
    { party: { kind: "package", dependency: "@scope/name" }, specifier: "@scope/name/client" },
    { party: { kind: "scheme", scheme: "node:" }, specifier: "node:fs" },
    { party: { kind: "scheme-module", specifier: "node:fs" }, specifier: "node:fs" },
    { party: { kind: "scheme-module", specifier: "node:fs" }, specifier: { dependency: "fs" } },
    { party: { kind: "package", dependency: "lodash" }, specifier: "lodash/fp" },
  ])(
    "holds one bound to a $party.kind party over an import of $specifier at its check and file",
    ({ party, specifier }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const record: AuthorisedLocation = {
        ...createImportLocation({ adapter: adapter.value }),
        holding: {
          ...CARRIED_HOLDING,
          binding: { "outside-party": party },
        },
      };
      const site = {
        check: IMPORT_CHECK,
        file: adapter.value,
        specifics: { "outside-party": specifier },
        recipes: [ADAPTER_PER_OUTSIDE_PARTY],
      };

      const holding = holdsAt({ record, site, content: CONTENT });

      expect(holding).toBe("holds");
    },
  );

  it.each<PartyRow>([
    { party: { kind: "package", dependency: "zod" }, specifier: "zod-extra" },
    { party: { kind: "scheme", scheme: "node:" }, specifier: "lodash" },
    { party: { kind: "scheme-module", specifier: "node:fs" }, specifier: "fs" },
    { party: { kind: "scheme-module", specifier: "node:fs" }, specifier: "node:path" },
    { party: { kind: "scheme-module", specifier: "node:fs" }, specifier: "node:fs/promises" },
  ])(
    "does not hold one bound to a $party.kind party over an import of $specifier, another outside party",
    ({ party, specifier }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const record: AuthorisedLocation = {
        ...createImportLocation({ adapter: adapter.value }),
        holding: {
          ...CARRIED_HOLDING,
          binding: { "outside-party": party },
        },
      };
      const site = {
        check: IMPORT_CHECK,
        file: adapter.value,
        specifics: { "outside-party": specifier },
        recipes: [ADAPTER_PER_OUTSIDE_PARTY],
      };

      const holding = holdsAt({ record, site, content: CONTENT });

      expect(holding).toBe("does-not-hold");
    },
  );

  it("does not hold over an import whose outside party is not reported", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: IMPORT_CHECK,
      file: adapter.value,
      specifics: {},
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: createImportLocation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it("does not hold over an import of its party in another file", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const site = {
      check: IMPORT_CHECK,
      file: otherFile.value,
      specifics: { "outside-party": "zod" },
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: createImportLocation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it("does not hold over an import of its party at another check", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: {
        name: "import-in-types",
        symptom: OUTSIDE_IMPORT,
        page: "outside-import-past-a-boundary/import-in-types.md",
        engines: [],
        forms: [],
        findingSpecifics: [],
      } satisfies Check,
      file: adapter.value,
      specifics: { "outside-party": "zod" },
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({
      record: createImportLocation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(holding).toBe("does-not-hold");
  });

  it.each<HoldingRow>([
    { specifier: "zod", recordParty: "zod", holding: "holds" },
    { specifier: "uuid", recordParty: "zod", holding: "does-not-hold" },
    { specifier: "zod", recordParty: "uuid", holding: "does-not-hold" },
    { specifier: "uuid", recordParty: "uuid", holding: "holds" },
  ])(
    "answers an import of $specifier by a record for $recordParty in the same file only when the party is its own",
    ({ specifier, recordParty, holding }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const record: AuthorisedLocation = {
        ...createImportLocation({ adapter: adapter.value }),
        holding: {
          ...CARRIED_HOLDING,
          binding: { "outside-party": { kind: "package", dependency: recordParty } },
        },
      };
      const site = {
        check: IMPORT_CHECK,
        file: adapter.value,
        specifics: { "outside-party": specifier },
        recipes: [ADAPTER_PER_OUTSIDE_PARTY],
      };

      const held = holdsAt({ record, site, content: CONTENT });

      expect(held).toBe(holding);
    },
  );
});

describe("holdsAt, dependency records", () => {
  it("holds nothing, since no check asks for a dependency record yet", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const record: HoneRecord = {
      kind: "dependency-record",
      dependency: "zod",
      nativeWay: "hand-written parsing",
      whyNotEnough: "Each adapter would repeat its checks.",
    };
    const site = {
      check: IMPORT_CHECK,
      file: adapter.value,
      specifics: { "outside-party": "zod" },
      recipes: [ADAPTER_PER_OUTSIDE_PARTY],
    };

    const holding = holdsAt({ record, site, content: CONTENT });

    expect(holding).toBe("does-not-hold");
  });
});

describe("holdsAt, a record that names one check of its symptom", () => {
  it.each([
    { kind: "debt", recordOver: createCastDebt, check: NON_NULL_CHECK },
    { kind: "authorised-location", recordOver: createCastLocation, check: NON_NULL_CHECK },
  ] as const)(
    "does not hold a $kind naming one check over a site of the symptom found by $check.name",
    ({ recordOver, check }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const record = recordOver({ adapter: adapter.value });
      const site = {
        check,
        file: adapter.value,
        specifics: {},
        recipes: [],
      };

      const holding = holdsAt({ record, site, content: CONTENT });

      expect(holding).toBe("does-not-hold");
    },
  );

  it.each<CheckRow>([{ check: CAST_CHECK }, { check: NON_NULL_CHECK }])(
    "holds debt naming no check over every site of its symptom, here one found by $check.name",
    ({ check }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const site = {
        check,
        file: adapter.value,
        specifics: {},
        recipes: [],
      };

      const holding = holdsAt({
        record: createDebt({ adapter: adapter.value }),
        site,
        content: CONTENT,
      });

      expect(holding).toBe("holds");
    },
  );
});

describe("holdsAt, an authorised location naming a check its symptom does not have", () => {
  it.each<CheckRow>([{ check: CAST_CHECK }, { check: NON_NULL_CHECK }])(
    "holds no site of its symptom, here one found by $check.name, and never widens to the whole symptom",
    ({ check }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const site = {
        check,
        file: adapter.value,
        specifics: {},
        recipes: [],
      };

      const holding = holdsAt({
        record: createUnknownCheckLocation({ adapter: adapter.value }),
        site,
        content: CONTENT,
      });

      expect(holding).toBe("does-not-hold");
    },
  );
});

const HELD_CAST: HeldCheck<"recipes"> = { ...CAST_CHECK, heldSymptom: { recipes: [] } };

const HELD_NON_NULL: HeldCheck<"recipes"> = { ...NON_NULL_CHECK, heldSymptom: { recipes: [] } };

const HELD_IMPORT: HeldCheck<"recipes"> = {
  ...IMPORT_CHECK,
  heldSymptom: { recipes: [ADAPTER_PER_OUTSIDE_PARTY] },
};

describe("mapRecordToAnsweredFiles", () => {
  it("answers every check of the symptom at the file for a debt on the whole symptom", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const answers = mapRecordToAnsweredFiles({ record: createDebt({ adapter: adapter.value }) });

    expect(answers).toEqual([
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: adapter.value },
    ]);
  });

  it("answers the one check at the file for a debt that names it", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const answers = mapRecordToAnsweredFiles({
      record: createCastDebt({ adapter: adapter.value }),
    });

    expect(answers).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        symptom: "claimed-type",
        check: "cast-expressions",
        file: adapter.value,
      },
    ]);
  });

  it("answers the one check at the file for an authorised location that binds nothing", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const answers = mapRecordToAnsweredFiles({
      record: createCastLocation({ adapter: adapter.value }),
    });

    expect(answers).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        symptom: "claimed-type",
        check: "cast-expressions",
        file: adapter.value,
      },
    ]);
  });

  it("answers nothing for an authorised location bound to an outside party, since the check still runs on the file's other imports", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const answers = mapRecordToAnsweredFiles({
      record: createImportLocation({ adapter: adapter.value }),
    });

    expect(answers).toEqual([]);
  });

  it("answers nothing for an authorised location whose check its symptom does not have", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const answers = mapRecordToAnsweredFiles({
      record: createUnknownCheckLocation({ adapter: adapter.value }),
    });

    expect(answers).toEqual([]);
  });

  it("answers nothing at a file for a deviation, which answers by recipe", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const answers = mapRecordToAnsweredFiles({
      record: createDeviation({ adapter: adapter.value }),
    });

    expect(answers).toEqual([]);
  });

  it("answers nothing at a file for a dependency record", () => {
    const answers = mapRecordToAnsweredFiles({
      record: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "parsing",
        whyNotEnough: "Repeated.",
      },
    });

    expect(answers).toEqual([]);
  });
});

const HELD_CHECKS = [HELD_CAST, HELD_NON_NULL, HELD_IMPORT];

describe("createResolvedSite", () => {
  it("gives the site with the recipes of its check's held symptom", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: HELD_IMPORT,
      file: adapter.value,
      specifics: { "outside-party": "zod" },
    };

    const resolved = createResolvedSite({ site });

    expect(resolved).toEqual({ ...site, recipes: [ADAPTER_PER_OUTSIDE_PARTY] });
  });
});

describe("listReachedPlaces", () => {
  it("places a debt on a whole symptom at its file for every check of the symptom", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const places = listReachedPlaces({
      record: createDebt({ adapter: adapter.value }),
      checks: HELD_CHECKS,
    });

    expect(places).toEqual([
      {
        check: {
          name: "cast-expressions",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
        file: adapter.value,
      },
      {
        check: {
          name: "non-null-assertions",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
        file: adapter.value,
      },
    ]);
  });

  it("places a debt that names one check at its file for that check alone", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const places = listReachedPlaces({
      record: createCastDebt({ adapter: adapter.value }),
      checks: HELD_CHECKS,
    });

    expect(places).toEqual([
      {
        check: {
          name: "cast-expressions",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
        file: adapter.value,
      },
    ]);
  });

  it("places an authorised location bound to an outside party at its file for its check alone", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const places = listReachedPlaces({
      record: createImportLocation({ adapter: adapter.value }),
      checks: HELD_CHECKS,
    });

    expect(places).toEqual([
      {
        check: {
          name: "import-or-require",
          symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
        },
        file: adapter.value,
      },
    ]);
  });

  it("places a deviation at its file for the checks whose held symptom has its recipe", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const places = listReachedPlaces({
      record: createAdapterDeviation({ adapter: adapter.value }),
      checks: HELD_CHECKS,
    });

    expect(places).toEqual([
      {
        check: {
          name: "import-or-require",
          symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
        },
        file: adapter.value,
      },
    ]);
  });

  it("places a dependency record nowhere", () => {
    const dependency: HoneRecord = {
      kind: "dependency-record",
      dependency: "zod",
      nativeWay: "by hand",
      whyNotEnough: "Each adapter would repeat its checks.",
    };

    const places = listReachedPlaces({ record: dependency, checks: HELD_CHECKS });

    expect(places).toEqual([]);
  });
});

describe("holdsAt, an authorised location on a cast check", () => {
  it.each([
    {
      name: "bound to RowShape a cast to RowShape",
      binding: { "target-type": "RowShape" },
      reported: { "target-type": "RowShape" },
      holding: "holds",
    },
    {
      name: "bound to RowShape a cast to OtherShape",
      binding: { "target-type": "RowShape" },
      reported: { "target-type": "OtherShape" },
      holding: "does-not-hold",
    },
    {
      name: "with no target a cast that reports one",
      binding: {},
      reported: { "target-type": "RowShape" },
      holding: "does-not-hold",
    },
    {
      name: "with no target a cast that reports none",
      binding: {},
      reported: {},
      holding: "holds",
    },
    {
      name: "bound to RowShape a cast that reports no target",
      binding: { "target-type": "RowShape" },
      reported: {},
      holding: "does-not-hold",
    },
  ] as const)(
    "answers $name only as its binding states: $holding",
    ({ binding, reported, holding }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const record: AuthorisedLocation = {
        ...createCastLocation({ adapter: adapter.value }),
        holding: { ...CARRIED_HOLDING, binding },
      };
      const site = {
        check: CAST_CHECK,
        file: adapter.value,
        specifics: reported,
        recipes: [],
      };

      const held = holdsAt({ record, site, content: CONTENT });

      expect(held).toBe(holding);
    },
  );
});

describe("holdsAt, an authorised location bound to flagged names", () => {
  it.each([
    { reportedName: "PATH", holding: "holds" },
    { reportedName: "item_count", holding: "does-not-hold" },
  ] as const)(
    "bound to GIT_DIR and PATH, answers a site reporting $reportedName as: $holding",
    ({ reportedName, holding }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const flaggedNameSymptom: Symptom = {
        ...CLAIMED_TYPE_SYMPTOM,
        correctUses: [
          { situation: "the adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["flagged-name"] },
        ],
      };
      const content = createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: { ...CATALOGUE, symptoms: [flaggedNameSymptom] },
          },
        ],
      });
      const record: AuthorisedLocation = {
        ...createCastLocation({ adapter: adapter.value }),
        holding: { ...CARRIED_HOLDING, binding: { "flagged-name": ["GIT_DIR", "PATH"] } },
      };
      const site = {
        check: CAST_CHECK,
        file: adapter.value,
        specifics: { "flagged-name": reportedName },
        recipes: [],
      };

      const held = holdsAt({ record, site, content });

      expect(held).toBe(holding);
    },
  );
});

describe("holdsAt, an authorised location bound to a pattern", () => {
  it.each([
    { reportedPattern: "/^\\d+$/u", holding: "holds" },
    { reportedPattern: "/^\\d+$/", holding: "does-not-hold" },
  ] as const)(
    "bound to /^\\d+$/u, answers a site reporting $reportedPattern as: $holding",
    ({ reportedPattern, holding }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const patternSymptom: Symptom = {
        ...CLAIMED_TYPE_SYMPTOM,
        correctUses: [
          { situation: "the adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["pattern"] },
        ],
      };
      const content = createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...CATALOGUE, symptoms: [patternSymptom] } },
        ],
      });
      const record: AuthorisedLocation = {
        ...createCastLocation({ adapter: adapter.value }),
        holding: { ...CARRIED_HOLDING, binding: { pattern: "/^\\d+$/u" } },
      };
      const site = {
        check: CAST_CHECK,
        file: adapter.value,
        specifics: { pattern: reportedPattern },
        recipes: [],
      };

      const held = holdsAt({ record, site, content });

      expect(held).toBe(holding);
    },
  );
});

describe("holdsAt, an authorised location bound to the config a finding was referenced from", () => {
  it.each([
    { reportedRoot: "packages/web/tsconfig.json", holding: "holds" },
    { reportedRoot: "packages/api/tsconfig.json", holding: "does-not-hold" },
  ] as const)(
    "bound to packages/web/tsconfig.json, answers a site referenced from $reportedRoot as: $holding",
    ({ reportedRoot, holding }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const referencedSymptom: Symptom = {
        ...CLAIMED_TYPE_SYMPTOM,
        correctUses: [
          { situation: "the adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["referenced-from"] },
        ],
      };
      const content = createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: { ...CATALOGUE, symptoms: [referencedSymptom] },
          },
        ],
      });
      const record: AuthorisedLocation = {
        ...createCastLocation({ adapter: adapter.value }),
        holding: {
          ...CARRIED_HOLDING,
          binding: { "referenced-from": "packages/web/tsconfig.json" },
        },
      };
      const site = {
        check: CAST_CHECK,
        file: adapter.value,
        specifics: { "referenced-from": reportedRoot },
        recipes: [],
      };

      const held = holdsAt({ record, site, content });

      expect(held).toBe(holding);
    },
  );
});

describe("holdsAt, a pattern's location when copies elsewhere come and go", () => {
  it.each([
    { name: "one other file", others: ["src/export/rows.ts"], more: 0 },
    { name: "a copy added", others: ["src/export/rows.ts", "src/sync/rows.ts"], more: 0 },
    {
      name: "copies past those shown",
      others: ["src/export/rows.ts", "src/sync/rows.ts"],
      more: 40,
    },
  ] as const)("holds at a site whose finding names $name", ({ others, more }) => {
    const adapterPath = createRepoPath(ADAPTER);
    assert(adapterPath.outcome === "ok");
    const adapter = adapterPath.value;
    const paths = everyOk({ entries: others, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [first, ...rest] = paths.value;
    assert(first !== undefined);
    const patternSymptom: Symptom = {
      ...CLAIMED_TYPE_SYMPTOM,
      correctUses: [
        { situation: "the adapter", kind: AUTHORISED_LOCATION_KIND, binds: ["pattern"] },
      ],
    };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...CATALOGUE, symptoms: [patternSymptom] } },
      ],
    });
    const record: AuthorisedLocation = {
      ...createCastLocation({ adapter }),
      holding: { ...CARRIED_HOLDING, binding: { pattern: "/^\\d+$/u" } },
    };
    const finding = {
      check: CAST_CHECK,
      file: adapter,
      specifics: { pattern: "/^\\d+$/u" },
      recipes: [],
      alsoWrittenIn: { files: [first, ...rest], more },
    };

    const held = holdsAt({ record, site: finding, content });

    expect(held).toBe("holds");
  });
});

describe("mapSiteToUnreportedSpecifics", () => {
  it.each([
    {
      name: "a location bound to RowShape at a cast that reports no target",
      binding: { "target-type": "RowShape" },
      reported: {},
      unreported: [{ specific: "target-type", check: "claimed-type#cast-expressions" }],
    },
    {
      name: "a location bound to RowShape at a cast that reports its target",
      binding: { "target-type": "RowShape" },
      reported: { "target-type": "RowShape" },
      unreported: [],
    },
    {
      name: "a location that binds no target at a cast that reports none",
      binding: {},
      reported: {},
      unreported: [],
    },
  ] as const)(
    "names what the check does not report for $name",
    ({ binding, reported, unreported }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const check: Check = { ...CAST_CHECK, findingSpecifics: ["target-type"] };
      const site = {
        check,
        file: adapter.value,
        specifics: reported,
        recipes: [],
      };
      const record: AuthorisedLocation = {
        ...createCastLocation({ adapter: adapter.value }),
        holding: { ...CARRIED_HOLDING, binding },
      };

      const named = mapSiteToUnreportedSpecifics({
        record,
        site,
        content: CONTENT,
      });

      expect(named).toEqual(unreported);
    },
  );

  it("names nothing for a check whose findings never report a target type", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: CAST_CHECK,
      file: adapter.value,
      specifics: {},
      recipes: [],
    };
    const record: AuthorisedLocation = {
      ...createCastLocation({ adapter: adapter.value }),
      holding: { ...CARRIED_HOLDING, binding: { "target-type": "RowShape" } },
    };

    const named = mapSiteToUnreportedSpecifics({
      record,
      site,
      content: CONTENT,
    });

    expect(named).toEqual([]);
  });

  it.each([
    { held: [CLAIMED_TYPE_SYMPTOM], lacking: ["target-type"] },
    { held: [OUTSIDE_IMPORT_SYMPTOM], lacking: [] },
  ])(
    "reads the specifics a cast location lacks, $lacking, from the symptom the content holds",
    ({ held, lacking: expected }) => {
      const adapter = createRepoPath(ADAPTER);
      assert(adapter.outcome === "ok");
      const content = createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...CATALOGUE, symptoms: held } }],
      });
      const site = {
        check: CAST_CHECK,
        file: adapter.value,
        specifics: { "target-type": "RowShape" },
        recipes: [],
      };

      const lacking = mapSiteToLackingSpecifics({
        record: createCastLocation({ adapter: adapter.value }),
        site,
        content,
      });

      expect(lacking).toEqual(expected);
    },
  );

  it("names nothing for a location in another file", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const check: Check = { ...CAST_CHECK, findingSpecifics: ["target-type"] };
    const site = { check, file: otherFile.value, specifics: {}, recipes: [] };
    const record: AuthorisedLocation = {
      ...createCastLocation({ adapter: adapter.value }),
      holding: { ...CARRIED_HOLDING, binding: { "target-type": "RowShape" } },
    };

    const named = mapSiteToUnreportedSpecifics({
      record,
      site,
      content: CONTENT,
    });

    expect(named).toEqual([]);
  });
});

describe("mapSiteToLackingSpecifics", () => {
  it("names the target type a cast reports that a location at its check and file does not bind", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: CAST_CHECK,
      file: adapter.value,
      specifics: { "target-type": "RowShape" },
      recipes: [],
    };

    const lacking = mapSiteToLackingSpecifics({
      record: createCastLocation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(lacking).toEqual(["target-type"]);
  });

  it("names nothing for a location in another file", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const site = {
      check: CAST_CHECK,
      file: otherFile.value,
      specifics: { "target-type": "RowShape" },
      recipes: [],
    };

    const lacking = mapSiteToLackingSpecifics({
      record: createCastLocation({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(lacking).toEqual([]);
  });

  it("names nothing for a debt, which binds no specific", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const site = {
      check: CAST_CHECK,
      file: adapter.value,
      specifics: { "target-type": "RowShape" },
      recipes: [],
    };

    const lacking = mapSiteToLackingSpecifics({
      record: createCastDebt({ adapter: adapter.value }),
      site,
      content: CONTENT,
    });

    expect(lacking).toEqual([]);
  });
});
