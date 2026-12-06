import { assert, describe, expect, it } from "vitest";

import type {
  Case,
  CheckAddress,
  Pointed,
  Recipe,
  Rule,
  SymptomAddress,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  CatalogueNote,
  AuthorisedLocation,
  Debt,
  DependencyRecord,
  Deviation,
  RecordRefusal,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../../domain/records/why-chain.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  carriedLine,
  recordNoteLine,
  recordPlaceText,
  recordReferenceText,
  recordSubjectText,
  refusedLines,
} from "./record-lines.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const DECLARED_NOT_ASSERTED: Rule = {
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: { name: "one-place-decides", title: "One place decides" },
  standing: "accepted",
};

const OWED_DECLARED_NOT_ASSERTED: Pointed = { kind: "rule", rule: DECLARED_NOT_ASSERTED };

const GIVES_A_VALUE_ITS_TYPE: Case = {
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [OWED_DECLARED_NOT_ASSERTED],
};

const WORLD_VALUES_THROUGH_A_PORT: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "world-values-through-a-port",
  title: "World values through a port",
  standing: "accepted",
  reason: { text: "the world reaches a unit through a port", standing: "accepted" },
};

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const CAST_CHECK: CheckAddress = { name: "cast-expressions", symptom: CLAIMED_TYPE };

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

const FILE = "src/adapters/stripe-webhook.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const REFUSAL_FILES = [
  AUTHORISED_FILE,
  "hone-records/authorised-locations/date-used-directly.json",
  "hone-records/authorised-locations",
  "src/cart/cart.ts",
] as const;

const STATED_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: WHOLE_SYMPTOM,
  file: FILE,
  holding: { held: "stated" },
} as const satisfies Omit<Debt, "file"> & { readonly file: string };

const CARRIED_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: WHOLE_SYMPTOM,
  file: FILE,
  holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
} as const satisfies Omit<Debt, "file"> & { readonly file: string };

const MATCHED_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  file: FILE,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "the-catalogue",
      case: GIVES_A_VALUE_ITS_TYPE,
      owes: OWED_DECLARED_NOT_ASSERTED,
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} as const satisfies Omit<AuthorisedLocation, "file"> & { readonly file: string };

const UNKNOWN_CASE_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  file: FILE,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} as const satisfies Omit<AuthorisedLocation, "file"> & { readonly file: string };

const UNOWED_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  file: FILE,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "written out answers" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} as const satisfies Omit<AuthorisedLocation, "file"> & { readonly file: string };

const CARRIED_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  file: FILE,
  holding: {
    binding: {},
    held: "carried",
    entry: {},
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} as const satisfies Omit<AuthorisedLocation, "file"> & { readonly file: string };

const DEVIATION = {
  kind: "deviation",
  recipe: WORLD_VALUES_THROUGH_A_PORT,
  file: FILE,
  reasonFails: "Fails.",
  evidence: "Evidence.",
  ruleHolds: "Holds.",
} as const satisfies Omit<Deviation, "file"> & { readonly file: string };

const DEPENDENCY = {
  kind: "dependency-record",
  dependency: "zod",
  nativeWay: "hand-written parsing",
  whyNotEnough: "Not enough.",
} satisfies DependencyRecord;

const CAST_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: {
    reaches: "one-check",
    check: { name: "cast-expressions", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
  },
  file: FILE,
  holding: { held: "stated" },
} as const satisfies Omit<Debt, "file"> & { readonly file: string };

const UNKNOWN_CHECK_LOCATION = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "unknown-check", check: "cast-old" },
  file: FILE,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "the-catalogue",
      case: GIVES_A_VALUE_ITS_TYPE,
      owes: OWED_DECLARED_NOT_ASSERTED,
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} as const satisfies Omit<AuthorisedLocation, "file"> & { readonly file: string };

const CARRIED_UNKNOWN_CHECK_LOCATION = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "unknown-check", check: "cast-old" },
  file: FILE,
  holding: {
    binding: {},
    held: "carried",
    entry: {},
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} as const satisfies Omit<AuthorisedLocation, "file"> & { readonly file: string };

describe("recordPlaceText", () => {
  it("names a record by its records file and its index in that file's records", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const placeText = recordPlaceText({ place: { file: debtFile.value, index: 3 } });

    expect(placeText).toBe("hone-records/debt/claimed-type.json records[3]");
  });

  it.each([
    {
      name: "a space",
      file: "hone-records/debt/claimed type.json",
      text: '"hone-records/debt/claimed type.json" records[3]',
    },
    {
      name: "a double quote",
      file: 'hone-records/debt/claimed"type.json',
      text: '"hone-records/debt/claimed\\"type.json" records[3]',
    },
  ] as const)(
    "writes a records file whose name holds $name as a JSON string, so the file is always one field",
    ({ file, text }) => {
      const recordsFile = createRepoPath(file);
      assert(recordsFile.outcome === "ok");

      const printed = recordPlaceText({ place: { file: recordsFile.value, index: 3 } });

      expect(printed).toBe(text);
    },
  );
});

describe("recordSubjectText", () => {
  it.each([
    { name: "debt", record: STATED_DEBT, text: "claimed-type debt src/adapters/stripe-webhook.ts" },
    {
      name: "carried debt",
      record: CARRIED_DEBT,
      text: "claimed-type debt src/adapters/stripe-webhook.ts carried",
    },
    {
      name: "an authorised location that matches the catalogue",
      record: MATCHED_LOCATION,
      text: "claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts",
    },
    {
      name: "an authorised location on a case the catalogue does not hold",
      record: UNKNOWN_CASE_LOCATION,
      text: 'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no case "parses a webhook", owing "declared-not-asserted"',
    },
    {
      name: "an authorised location owing what its case does not owe",
      record: UNOWED_LOCATION,
      text: 'claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: gives-a-value-its-type does not owe "written out answers"',
    },
    {
      name: "a carried authorised location",
      record: CARRIED_LOCATION,
      text: "claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts carried",
    },
    {
      name: "a deviation",
      record: DEVIATION,
      text: "world-values-through-a-port deviation src/adapters/stripe-webhook.ts",
    },
    {
      name: "an authorised location bound to a package",
      record: {
        kind: "authorised-location",
        symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
        reach: {
          reaches: "one-check",
          check: {
            name: "import-or-require",
            symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
          },
        },
        file: "src/adapters/schemas.ts",
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "zod" } },
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: GIVES_A_VALUE_ITS_TYPE,
            owes: OWED_DECLARED_NOT_ASSERTED,
          },
          whyChain: CAUSAL_WHY_CHAIN,
        },
      },
      text: "outside-import-past-a-boundary#import-or-require authorised-location src/adapters/schemas.ts for zod",
    },
    {
      name: "an authorised location bound to a target type",
      record: {
        ...CARRIED_LOCATION,
        holding: {
          ...CARRIED_LOCATION.holding,
          binding: { "target-type": "ReadonlyArray<RowShape>" },
        },
      },
      text: "claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts for target type ReadonlyArray<RowShape> carried",
    },
    {
      name: "a carried authorised location bound to a module of a scheme",
      record: {
        kind: "authorised-location",
        symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
        reach: {
          reaches: "one-check",
          check: {
            name: "import-or-require",
            symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
          },
        },
        file: "src/adapters/schemas.ts",
        holding: {
          binding: { "outside-party": { kind: "scheme-module", specifier: "node:fs" } },
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
      text: "outside-import-past-a-boundary#import-or-require authorised-location src/adapters/schemas.ts for node:fs carried",
    },
    {
      name: "a carried authorised location bound to a whole scheme",
      record: {
        kind: "authorised-location",
        symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
        reach: {
          reaches: "one-check",
          check: {
            name: "import-or-require",
            symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
          },
        },
        file: "src/adapters/schemas.ts",
        holding: {
          binding: { "outside-party": { kind: "scheme", scheme: "node:" } },
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
      text: "outside-import-past-a-boundary#import-or-require authorised-location src/adapters/schemas.ts for node: carried",
    },
    {
      name: "debt on one check",
      record: CAST_DEBT,
      text: "claimed-type#cast-expressions debt src/adapters/stripe-webhook.ts",
    },
    {
      name: "an authorised location naming a check its symptom does not have",
      record: UNKNOWN_CHECK_LOCATION,
      text: 'claimed-type#cast-old authorised-location src/adapters/stripe-webhook.ts note: the catalogue has no check "cast-old" of claimed-type',
    },
    {
      name: "a carried authorised location naming a check its symptom does not have",
      record: CARRIED_UNKNOWN_CHECK_LOCATION,
      text: 'claimed-type#cast-old authorised-location src/adapters/stripe-webhook.ts carried note: the catalogue has no check "cast-old" of claimed-type',
    },
    {
      name: "a team's debt on its whole symptom",
      record: {
        kind: "debt",
        symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "claimed-type" },
        reach: WHOLE_SYMPTOM,
        file: FILE,
        holding: { held: "stated" },
      },
      text: "acme/claimed-type debt src/adapters/stripe-webhook.ts",
    },
    {
      name: "a team's debt on one check",
      record: {
        kind: "debt",
        symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "claimed-type" },
          },
        },
        file: FILE,
        holding: { held: "stated" },
      },
      text: "acme/claimed-type#cast-expressions debt src/adapters/stripe-webhook.ts",
    },
    {
      name: "a team's carried authorised location naming a check its symptom does not have",
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "claimed-type" },
        reach: { reaches: "unknown-check", check: "cast-old" },
        file: FILE,
        holding: {
          binding: {},
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
      text: 'acme/claimed-type#cast-old authorised-location src/adapters/stripe-webhook.ts carried note: the catalogue has no check "cast-old" of claimed-type',
    },
    {
      name: "a team's deviation",
      record: {
        kind: "deviation",
        recipe: {
          ruleSet: { name: ruleSetNameOf("acme") },
          name: "world-values-through-a-port",
          title: "World values through a port",
          standing: "accepted",
          reason: { text: "the world reaches a unit through a port", standing: "accepted" },
        },
        file: FILE,
        reasonFails: "Fails.",
        evidence: "Evidence.",
        ruleHolds: "Holds.",
      },
      text: "acme/world-values-through-a-port deviation src/adapters/stripe-webhook.ts",
    },
  ] as const)("names $name by what it holds, its kind and its site", ({ record, text }) => {
    const file = createRepoPath(record.file);
    assert(file.outcome === "ok");

    const printed = recordSubjectText({ record: { ...record, file: file.value } });

    expect(printed).toBe(text);
  });

  it("names a dependency record by what it holds and its kind", () => {
    const printed = recordSubjectText({ record: DEPENDENCY });

    expect(printed).toBe("zod dependency-record");
  });
});

describe("recordReferenceText", () => {
  it.each([
    { name: "debt", record: STATED_DEBT, text: "debt" },
    { name: "carried debt", record: CARRIED_DEBT, text: "debt carried" },
    {
      name: "a matching authorised location",
      record: MATCHED_LOCATION,
      text: "authorised-location",
    },
    {
      name: "an authorised location with a note",
      record: UNOWED_LOCATION,
      text: 'authorised-location note: gives-a-value-its-type does not owe "written out answers"',
    },
    {
      name: "an authorised location bound to a package",
      record: {
        kind: "authorised-location",
        symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
        reach: {
          reaches: "one-check",
          check: {
            name: "import-or-require",
            symptom: { ...CLAIMED_TYPE, name: "outside-import-past-a-boundary" },
          },
        },
        file: "src/adapters/schemas.ts",
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "zod" } },
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: GIVES_A_VALUE_ITS_TYPE,
            owes: OWED_DECLARED_NOT_ASSERTED,
          },
          whyChain: CAUSAL_WHY_CHAIN,
        },
      },
      text: "authorised-location for zod",
    },
    { name: "a deviation", record: DEVIATION, text: "deviation world-values-through-a-port" },
    { name: "debt on one check", record: CAST_DEBT, text: "debt" },
    {
      name: "an authorised location naming a check its symptom does not have",
      record: UNKNOWN_CHECK_LOCATION,
      text: 'authorised-location note: the catalogue has no check "cast-old" of claimed-type',
    },
  ] as const)("names $name by its kind, beside the finding it answers", ({ record, text }) => {
    const file = createRepoPath(record.file);
    assert(file.outcome === "ok");

    const printed = recordReferenceText({ record: { ...record, file: file.value } });

    expect(printed).toBe(text);
  });

  it("names a dependency record by its kind, beside the finding it answers", () => {
    const printed = recordReferenceText({ record: DEPENDENCY });

    expect(printed).toBe("dependency-record zod");
  });
});

describe("refusedLines", () => {
  it.each<{ readonly name: string; readonly refusal: RecordRefusal; readonly line: string }>([
    {
      name: "a form refusal, by each issue's path and message",
      refusal: {
        kind: "form-refused",
        issues: [
          { path: ["file"], message: "Invalid input: expected string, received number" },
          { path: [], message: 'Unrecognized key: "kind"' },
        ],
      },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] form-refused file: Invalid input: expected string, received number; record: Unrecognized key: "kind"',
    },
    {
      name: "an unknown symptom",
      refusal: { kind: "unknown-symptom", symptom: "claimed type" },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] unknown-symptom "claimed type"',
    },
    {
      name: "debt naming a check its symptom does not have",
      refusal: { kind: "unknown-check", symptom: "claimed-type", check: "cast-old" },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] unknown-check "cast-old" of claimed-type',
    },
    {
      name: "an unknown recipe",
      refusal: { kind: "unknown-recipe", recipe: "stub-with-vi-fn" },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] unknown-recipe "stub-with-vi-fn"',
    },
    {
      name: "a recipe reason in other words than the catalogue's",
      refusal: {
        kind: "recipe-reason-not-the-catalogues",
        recipe: WORLD_VALUES_THROUGH_A_PORT,
        recipeReason: "ports",
      },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] recipe-reason-not-the-catalogues world-values-through-a-port: the catalogue gives its reason as "the world reaches a unit through a port"',
    },
    {
      name: "a named ban",
      refusal: { kind: "named-ban", dependency: "lodash" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] named-ban lodash",
    },
    {
      name: "an authorised location naming no check",
      refusal: { kind: "no-check-named", symptom: "claimed-type" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] no-check-named claimed-type",
    },
    {
      name: "an authorised location on a symptom with no authorised-location correct use",
      refusal: { kind: "no-authorised-correct-use", symptom: "branch-in-a-test" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] no-authorised-correct-use branch-in-a-test",
    },
    {
      name: "an authorised location naming an outside party its symptom does not bind",
      refusal: { kind: "specific-not-bound", symptom: "claimed-type", specific: "outside-party" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] specific-not-bound outside-party: claimed-type does not bind it",
    },
    {
      name: "an authorised location naming a target type its check does not report",
      refusal: { kind: "specific-not-reported", check: "cast-to-any", specific: "target-type" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] specific-not-reported target-type: cast-to-any does not report it",
    },
    {
      name: "a stated authorised location bound to a whole scheme",
      refusal: { kind: "scheme-party-stated", outsideParty: "node:" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] scheme-party-stated node:, a whole scheme, which only an upgraded record holds",
    },
    {
      name: "a carried record changed since the base",
      refusal: { kind: "carried-changed-since-base" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] carried-changed-since-base",
    },
  ])("prints $name", ({ refusal, line }) => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const place = { file: authorisedFile.value, index: 2 };

    const printed = refusedLines({ refused: { place, refusals: [refusal] } });

    expect(printed).toEqual([line]);
  });

  it.each([
    {
      name: "a misplaced record, by the file it belongs in",
      refusalOver: (paths: { readonly belongsIn: RepoPath }): RecordRefusal => ({
        kind: "misplaced",
        belongsIn: paths.belongsIn,
      }),
      line: "hone-records/authorised-locations/claimed-type.json records[2] misplaced hone-records/authorised-locations/date-used-directly.json",
    },
    {
      name: "a name that names no records file",
      refusalOver: (paths: { readonly locationsFolder: RepoPath }): RecordRefusal => ({
        kind: "not-a-records-name",
        folder: paths.locationsFolder,
        name: "../x",
      }),
      line: 'hone-records/authorised-locations/claimed-type.json records[2] not-a-records-name hone-records/authorised-locations "../x"',
    },
    {
      name: "a record held at a path git saw moved, by the path to repoint it to",
      refusalOver: (paths: { readonly movedTo: RepoPath }): RecordRefusal => ({
        kind: "held-at-moved-path",
        movedTo: paths.movedTo,
      }),
      line: "hone-records/authorised-locations/claimed-type.json records[2] held-at-moved-path src/cart/cart.ts: git moved its file there; run record-debt to repoint it",
    },
    {
      name: "a duplicate, by the record it repeats",
      refusalOver: (paths: { readonly authorisedFile: RepoPath }): RecordRefusal => ({
        kind: "duplicate",
        of: { file: paths.authorisedFile, index: 0 },
      }),
      line: "hone-records/authorised-locations/claimed-type.json records[2] duplicate of hone-records/authorised-locations/claimed-type.json records[0]",
    },
  ] as const)("prints $name", ({ refusalOver, line }) => {
    const paths = everyOk({ entries: REFUSAL_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [authorisedFile, belongsIn, locationsFolder, movedTo] = paths.value;
    const refusal = refusalOver({ authorisedFile, belongsIn, locationsFolder, movedTo });
    const place = { file: authorisedFile, index: 2 };

    const printed = refusedLines({ refused: { place, refusals: [refusal] } });

    expect(printed).toEqual([line]);
  });

  it("prints one line for each refusal of one record, in the order they were found", () => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const place = { file: authorisedFile.value, index: 2 };

    const lines = refusedLines({
      refused: {
        place,
        refusals: [
          { kind: "unknown-symptom", symptom: "x" },
          { kind: "carried-changed-since-base" },
        ],
      },
    });

    expect(lines).toEqual([
      'hone-records/authorised-locations/claimed-type.json records[2] unknown-symptom "x"',
      "hone-records/authorised-locations/claimed-type.json records[2] carried-changed-since-base",
    ]);
  });

  it("prints a line break inside a refusal's text as \\n, so the refusal stays on one line", () => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const place = { file: authorisedFile.value, index: 2 };

    const lines = refusedLines({
      refused: {
        place,
        refusals: [{ kind: "unknown-symptom", symptom: "claimed\ntype" }],
      },
    });

    expect(lines).toEqual([
      'hone-records/authorised-locations/claimed-type.json records[2] unknown-symptom "claimed\\ntype"',
    ]);
  });
});

describe("recordNoteLine", () => {
  it.each<{ readonly name: string; readonly note: CatalogueNote; readonly line: string }>([
    {
      name: "a check its symptom does not have",
      note: {
        kind: "unknown-check",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        check: "cast-old",
      },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] unknown-check: the catalogue has no check "cast-old" of claimed-type',
    },
    {
      name: "a case the catalogue does not hold",
      note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] unknown-case: the catalogue has no case "parses a webhook", owing "declared-not-asserted"',
    },
    {
      name: "an owes its case does not owe",
      note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "written-out-answers" },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] owes-not-owed: gives-a-value-its-type does not owe "written-out-answers"',
    },
  ])(
    "names the record by its place, then the note's kind and words, for $name",
    ({ note, line }) => {
      const authorisedFile = createRepoPath(AUTHORISED_FILE);
      assert(authorisedFile.outcome === "ok");
      const place = { file: authorisedFile.value, index: 2 };

      const noteLine = recordNoteLine({ recordNote: { place, note } });

      expect(noteLine).toBe(line);
    },
  );
});

describe("carriedLine", () => {
  it("names a carried record, its standing and what it lacks", () => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const place = { file: authorisedFile.value, index: 2 };

    const line = carriedLine({
      listing: {
        place,
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "unjudged", cause: "base-not-measured" },
      },
    });

    expect(line).toBe(
      "hone-records/authorised-locations/claimed-type.json records[2] unjudged lacks case, owes, whyChain",
    );
  });

  it("names a carried record that lacks nothing by its standing alone", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const line = carriedLine({
      listing: {
        place: { file: debtFile.value, index: 0 },
        lacks: [],
        standing: { judgement: "established" },
      },
    });

    expect(line).toBe("hone-records/debt/claimed-type.json records[0] established");
  });
});
