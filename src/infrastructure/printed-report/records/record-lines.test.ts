import { assert, describe, expect, it } from "vitest";

import type {
  CheckAddress,
  PointAddress,
  SymptomAddress,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  AuthorisedLocation,
  CatalogueNote,
  Debt,
  Deviation,
  HoneRecord,
  RecordRefusal,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../../domain/records/why-chain.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { OwnedName } from "../../../domain/rule-set/rule-set-identity.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  carriedLine,
  mapRecordNoteToLine,
  recordPlaceText,
  recordReferenceText,
  recordSubjectText,
  mapRefusedToLines,
} from "./record-lines.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const OWED_DECLARED_NOT_ASSERTED: PointAddress = {
  kind: "rule",
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
};

const GIVES_A_VALUE_ITS_TYPE: OwnedName = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
};

const WORLD_VALUES_THROUGH_A_PORT: OwnedName = {
  ruleSet: TOOL_RULE_SET,
  name: "world-values-through-a-port",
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

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const SCHEMAS_FILE = "src/adapters/schemas.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const STATED_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const CARRIED_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: WHOLE_SYMPTOM,
  holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
} satisfies Omit<Debt, "file">;

const MATCHED_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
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
} satisfies Omit<AuthorisedLocation, "file">;

const UNKNOWN_CASE_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

const UNOWED_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "written out answers" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

const CARRIED_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: {
    binding: {},
    held: "carried",
    entry: {},
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const DEVIATION = {
  kind: "deviation",
  recipe: WORLD_VALUES_THROUGH_A_PORT,
  reasonFails: "Fails.",
  evidence: "Evidence.",
  ruleHolds: "Holds.",
} satisfies Omit<Deviation, "file">;

const DEPENDENCY: HoneRecord = {
  kind: "dependency-record",
  dependency: "zod",
  nativeWay: "hand-written parsing",
  whyNotEnough: "Not enough.",
};

const CAST_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: {
    reaches: "one-check",
    check: { name: "cast-expressions", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
  },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const UNKNOWN_CHECK_LOCATION = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "unknown-check", check: "cast-old" },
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
} satisfies Omit<AuthorisedLocation, "file">;

const CARRIED_UNKNOWN_CHECK_LOCATION = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "unknown-check", check: "cast-old" },
  holding: {
    binding: {},
    held: "carried",
    entry: {},
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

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

      const placeText = recordPlaceText({ place: { file: recordsFile.value, index: 3 } });

      expect(placeText).toBe(text);
    },
  );
});

describe("recordSubjectText", () => {
  it.each<{
    readonly name: string;
    readonly record:
      | Omit<Debt, "file">
      | Omit<AuthorisedLocation, "file">
      | Omit<Deviation, "file">;
    readonly file: typeof WEBHOOK_FILE | typeof SCHEMAS_FILE;
    readonly text: string;
  }>([
    {
      name: "debt",
      record: STATED_DEBT,
      file: WEBHOOK_FILE,
      text: "claimed-type debt src/adapters/stripe-webhook.ts",
    },
    {
      name: "carried debt",
      record: CARRIED_DEBT,
      file: WEBHOOK_FILE,
      text: "claimed-type debt src/adapters/stripe-webhook.ts carried",
    },
    {
      name: "an authorised location that matches the catalogue",
      record: MATCHED_LOCATION,
      file: WEBHOOK_FILE,
      text: "claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts",
    },
    {
      name: "an authorised location on a case the catalogue does not hold",
      record: UNKNOWN_CASE_LOCATION,
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*"parses a webhook".*"declared-not-asserted"$/u,
      ),
    },
    {
      name: "an authorised location owing what its case does not owe",
      record: UNOWED_LOCATION,
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*\bgives-a-value-its-type\b.*"written out answers"$/u,
      ),
    },
    {
      name: "a carried authorised location",
      record: CARRIED_LOCATION,
      file: WEBHOOK_FILE,
      text: "claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts carried",
    },
    {
      name: "a deviation",
      record: DEVIATION,
      file: WEBHOOK_FILE,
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
      file: SCHEMAS_FILE,
      text: expect.stringMatching(
        /^outside-import-past-a-boundary#import-or-require authorised-location src\/adapters\/schemas\.ts .*\bzod$/u,
      ),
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
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*\bReadonlyArray<RowShape> carried$/u,
      ),
    },
    {
      name: "an authorised location bound to flagged names",
      record: {
        ...CARRIED_LOCATION,
        holding: {
          ...CARRIED_LOCATION.holding,
          binding: { "flagged-name": ["GIT_DIR", "PATH"] },
        },
      },
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*\bGIT_DIR\b.*\bPATH\b.* carried$/u,
      ),
    },
    {
      name: "an authorised location bound to a pattern",
      record: {
        ...CARRIED_LOCATION,
        holding: { ...CARRIED_LOCATION.holding, binding: { pattern: "/^\\d+$/u" } },
      },
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*\bpattern \/\^\\d\+\$\/u carried$/u,
      ),
    },
    {
      name: "an authorised location bound to the config a finding was referenced from",
      record: {
        ...CARRIED_LOCATION,
        holding: {
          ...CARRIED_LOCATION.holding,
          binding: { "referenced-from": "packages/web/tsconfig.json" },
        },
      },
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts .*\bpackages\/web\/tsconfig\.json carried$/u,
      ),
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
        holding: {
          binding: { "outside-party": { kind: "scheme-module", specifier: "node:fs" } },
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
      file: SCHEMAS_FILE,
      text: expect.stringMatching(
        /^outside-import-past-a-boundary#import-or-require authorised-location src\/adapters\/schemas\.ts .*\bnode:fs carried$/u,
      ),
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
        holding: {
          binding: { "outside-party": { kind: "scheme", scheme: "node:" } },
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
      file: SCHEMAS_FILE,
      text: expect.stringMatching(
        /^outside-import-past-a-boundary#import-or-require authorised-location src\/adapters\/schemas\.ts .*\bnode: carried$/u,
      ),
    },
    {
      name: "debt on one check",
      record: CAST_DEBT,
      file: WEBHOOK_FILE,
      text: "claimed-type#cast-expressions debt src/adapters/stripe-webhook.ts",
    },
    {
      name: "an authorised location naming a check its symptom does not have",
      record: UNKNOWN_CHECK_LOCATION,
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-old authorised-location src\/adapters\/stripe-webhook\.ts .*"cast-old".*(?<!\/)\bclaimed-type$/u,
      ),
    },
    {
      name: "a carried authorised location naming a check its symptom does not have",
      record: CARRIED_UNKNOWN_CHECK_LOCATION,
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^claimed-type#cast-old authorised-location src\/adapters\/stripe-webhook\.ts carried .*"cast-old".*(?<!\/)\bclaimed-type$/u,
      ),
    },
  ])("names $name by what it holds, its kind and its site", ({ record, file, text }) => {
    const recordFile = createRepoPath(file);
    assert(recordFile.outcome === "ok");
    const placed: HoneRecord = { ...record, file: recordFile.value };

    const subjectText = recordSubjectText({ record: placed });

    expect(subjectText).toEqual(text);
  });

  it("names a team's debt on its whole symptom by what it holds, its kind and its site", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordFile = createRepoPath(WEBHOOK_FILE);
    assert(recordFile.outcome === "ok");
    const placed: Debt = {
      kind: "debt",
      symptom: { ruleSet: { name: acme.value }, name: "claimed-type" },
      reach: WHOLE_SYMPTOM,
      holding: { held: "stated" },
      file: recordFile.value,
    };

    const subjectText = recordSubjectText({ record: placed });

    expect(subjectText).toBe("acme/claimed-type debt src/adapters/stripe-webhook.ts");
  });

  it("names a team's debt on one check by what it holds, its kind and its site", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordFile = createRepoPath(WEBHOOK_FILE);
    assert(recordFile.outcome === "ok");
    const placed: Debt = {
      kind: "debt",
      symptom: { ruleSet: { name: acme.value }, name: "claimed-type" },
      reach: {
        reaches: "one-check",
        check: {
          name: "cast-expressions",
          symptom: { ruleSet: { name: acme.value }, name: "claimed-type" },
        },
      },
      holding: { held: "stated" },
      file: recordFile.value,
    };

    const subjectText = recordSubjectText({ record: placed });

    expect(subjectText).toBe(
      "acme/claimed-type#cast-expressions debt src/adapters/stripe-webhook.ts",
    );
  });

  it("names a team's carried authorised location naming a check its symptom does not have by what it holds, its kind and its site", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordFile = createRepoPath(WEBHOOK_FILE);
    assert(recordFile.outcome === "ok");
    const placed: AuthorisedLocation = {
      kind: "authorised-location",
      symptom: { ruleSet: { name: acme.value }, name: "claimed-type" },
      reach: { reaches: "unknown-check", check: "cast-old" },
      holding: {
        binding: {},
        held: "carried",
        entry: {},
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "unjudged", cause: "base-not-measured" },
      },
      file: recordFile.value,
    };

    const subjectText = recordSubjectText({ record: placed });

    expect(subjectText).toEqual(
      expect.stringMatching(
        /^acme\/claimed-type#cast-old authorised-location src\/adapters\/stripe-webhook\.ts carried .*"cast-old".*(?<!\/)\bclaimed-type$/u,
      ),
    );
  });

  it("names a team's deviation by what it holds, its kind and its site", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordFile = createRepoPath(WEBHOOK_FILE);
    assert(recordFile.outcome === "ok");
    const placed: Deviation = {
      kind: "deviation",
      recipe: { ruleSet: { name: acme.value }, name: "world-values-through-a-port" },
      reasonFails: "Fails.",
      evidence: "Evidence.",
      ruleHolds: "Holds.",
      file: recordFile.value,
    };

    const subjectText = recordSubjectText({ record: placed });

    expect(subjectText).toBe(
      "acme/world-values-through-a-port deviation src/adapters/stripe-webhook.ts",
    );
  });

  it("names a dependency record by its dependency and its kind", () => {
    const subjectText = recordSubjectText({ record: DEPENDENCY });

    expect(subjectText).toBe("zod dependency-record");
  });
});

describe("recordReferenceText", () => {
  it.each<{
    readonly name: string;
    readonly record:
      | Omit<Debt, "file">
      | Omit<AuthorisedLocation, "file">
      | Omit<Deviation, "file">;
    readonly file: typeof WEBHOOK_FILE | typeof SCHEMAS_FILE;
    readonly text: string;
  }>([
    { name: "debt", record: STATED_DEBT, file: WEBHOOK_FILE, text: "debt" },
    { name: "carried debt", record: CARRIED_DEBT, file: WEBHOOK_FILE, text: "debt carried" },
    {
      name: "a matching authorised location",
      record: MATCHED_LOCATION,
      file: WEBHOOK_FILE,
      text: "authorised-location",
    },
    {
      name: "an authorised location with a note",
      record: UNOWED_LOCATION,
      file: WEBHOOK_FILE,
      text: expect.stringMatching(
        /^authorised-location .*\bgives-a-value-its-type\b.*"written out answers"$/u,
      ),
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
      file: SCHEMAS_FILE,
      text: expect.stringMatching(/^authorised-location .*\bzod$/u),
    },
    {
      name: "a deviation",
      record: DEVIATION,
      file: WEBHOOK_FILE,
      text: "deviation world-values-through-a-port",
    },
    { name: "debt on one check", record: CAST_DEBT, file: WEBHOOK_FILE, text: "debt" },
    {
      name: "an authorised location naming a check its symptom does not have",
      record: UNKNOWN_CHECK_LOCATION,
      file: WEBHOOK_FILE,
      text: expect.stringMatching(/^authorised-location .*"cast-old".*(?<!\/)\bclaimed-type$/u),
    },
  ])("names $name by its kind, beside the finding it answers", ({ record, file, text }) => {
    const recordFile = createRepoPath(file);
    assert(recordFile.outcome === "ok");
    const placed: HoneRecord = { ...record, file: recordFile.value };

    const referenceText = recordReferenceText({ record: placed });

    expect(referenceText).toEqual(text);
  });

  it("names a dependency record by its kind and its dependency", () => {
    const referenceText = recordReferenceText({ record: DEPENDENCY });

    expect(referenceText).toBe("dependency-record zod");
  });
});

describe("what an authorised location is bound to", () => {
  it("prints a package and a target type of the same name differently", () => {
    const recordFile = createRepoPath(SCHEMAS_FILE);
    assert(recordFile.outcome === "ok");
    const toPackage: AuthorisedLocation = {
      ...MATCHED_LOCATION,
      holding: {
        ...MATCHED_LOCATION.holding,
        binding: { "outside-party": { kind: "package", dependency: "zod" } },
      },
      file: recordFile.value,
    };
    const toTargetType: AuthorisedLocation = {
      ...MATCHED_LOCATION,
      holding: { ...MATCHED_LOCATION.holding, binding: { "target-type": "zod" } },
      file: recordFile.value,
    };

    const packageText = recordSubjectText({ record: toPackage });
    const targetTypeText = recordSubjectText({ record: toTargetType });

    expect(packageText).not.toBe(targetTypeText);
  });
});

describe("mapRefusedToLines", () => {
  it.each<{ readonly name: string; readonly refusal: RecordRefusal; readonly line: string }>([
    {
      name: "a form refusal, by each field refused and each fault in the why chain",
      refusal: {
        kind: "form-refused",
        faults: [
          {
            kind: "field-refused",
            path: ["held"],
            refusal: { kind: "number-too-small", minimum: 7 },
          },
          { kind: "root-evidence-missing" },
        ],
      },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] form-refused held\b.*\b7\b.*; whyChain\.rootEvidence\b/u,
      ),
    },
    {
      name: "an unknown symptom",
      refusal: { kind: "unknown-symptom", symptom: "claimed type" },
      line: 'hone-records/authorised-locations/claimed-type.json records[2] unknown-symptom "claimed type"',
    },
    {
      name: "debt naming a check its symptom does not have",
      refusal: { kind: "unknown-check", symptom: "claimed-type", check: "cast-old" },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] unknown-check "cast-old" .*\bclaimed-type$/u,
      ),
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
        catalogueReason: "the world reaches a unit through a port",
      },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] recipe-reason-not-the-catalogues world-values-through-a-port: .*"the world reaches a unit through a port"$/u,
      ),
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
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] specific-not-bound outside-party: .*\bclaimed-type\b.+/u,
      ),
    },
    {
      name: "an authorised location naming a target type its check does not report",
      refusal: { kind: "specific-not-reported", check: "cast-to-any", specific: "target-type" },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] specific-not-reported target-type: .*\bcast-to-any\b.+/u,
      ),
    },
    {
      name: "a stated authorised location bound to a whole scheme",
      refusal: { kind: "scheme-party-stated", outsideParty: "node:" },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] scheme-party-stated node:.+/u,
      ),
    },
    {
      name: "a carried record changed since the base",
      refusal: { kind: "carried-changed-since-base" },
      line: "hone-records/authorised-locations/claimed-type.json records[2] carried-changed-since-base",
    },
  ])("prints $name", ({ refusal, line }) => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");

    const lines = mapRefusedToLines({
      refused: { place: { file: authorisedFile.value, index: 2 }, refusals: [refusal] },
    });

    expect(lines).toEqual([line]);
  });

  it("prints a misplaced record by the file it belongs in", () => {
    const paths = everyOk({
      entries: [
        AUTHORISED_FILE,
        "hone-records/authorised-locations/date-used-directly.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, belongsIn] = paths.value;

    const lines = mapRefusedToLines({
      refused: {
        place: { file: authorisedFile, index: 2 },
        refusals: [{ kind: "misplaced", belongsIn }],
      },
    });

    expect(lines).toEqual([
      "hone-records/authorised-locations/claimed-type.json records[2] misplaced hone-records/authorised-locations/date-used-directly.json",
    ]);
  });

  it("prints a name that names no records file, with the folder it was found in", () => {
    const paths = everyOk({
      entries: [AUTHORISED_FILE, "hone-records/authorised-locations"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, folder] = paths.value;

    const lines = mapRefusedToLines({
      refused: {
        place: { file: authorisedFile, index: 2 },
        refusals: [{ kind: "not-a-records-name", folder, name: "../x" }],
      },
    });

    expect(lines).toEqual([
      'hone-records/authorised-locations/claimed-type.json records[2] not-a-records-name hone-records/authorised-locations "../x"',
    ]);
  });

  it("prints a record held at a path git saw moved, by the path to repoint it to", () => {
    const paths = everyOk({
      entries: [AUTHORISED_FILE, "src/cart/cart.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, movedTo] = paths.value;

    const lines = mapRefusedToLines({
      refused: {
        place: { file: authorisedFile, index: 2 },
        refusals: [{ kind: "held-at-moved-path", movedTo }],
      },
    });

    expect(lines).toEqual([
      expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] held-at-moved-path src\/cart\/cart\.ts: .*\brecord-debt\b/u,
      ),
    ]);
  });

  it("prints a duplicate by the record it repeats", () => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");

    const lines = mapRefusedToLines({
      refused: {
        place: { file: authorisedFile.value, index: 2 },
        refusals: [{ kind: "duplicate", of: { file: authorisedFile.value, index: 0 } }],
      },
    });

    expect(lines).toEqual([
      expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] duplicate .*\bhone-records\/authorised-locations\/claimed-type\.json records\[0\]$/u,
      ),
    ]);
  });

  it("prints one line for each refusal of one record, in the order they were found", () => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");

    const lines = mapRefusedToLines({
      refused: {
        place: { file: authorisedFile.value, index: 2 },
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

    const lines = mapRefusedToLines({
      refused: {
        place: { file: authorisedFile.value, index: 2 },
        refusals: [{ kind: "unknown-symptom", symptom: "claimed\ntype" }],
      },
    });

    expect(lines).toEqual([
      'hone-records/authorised-locations/claimed-type.json records[2] unknown-symptom "claimed\\ntype"',
    ]);
  });
});

describe("mapRecordNoteToLine", () => {
  it.each<{ readonly name: string; readonly note: CatalogueNote; readonly line: string }>([
    {
      name: "a check its symptom does not have",
      note: {
        kind: "unknown-check",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        check: "cast-old",
      },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] unknown-check: .*"cast-old".*\bclaimed-type$/u,
      ),
    },
    {
      name: "a case the catalogue does not hold",
      note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] unknown-case: .*"parses a webhook".*"declared-not-asserted"$/u,
      ),
    },
    {
      name: "an owes its case does not owe",
      note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "written-out-answers" },
      line: expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] owes-not-owed: .*\bgives-a-value-its-type\b.*"written-out-answers"$/u,
      ),
    },
  ])(
    "names the record by its place, then the note's kind and words, for $name",
    ({ note, line }) => {
      const authorisedFile = createRepoPath(AUTHORISED_FILE);
      assert(authorisedFile.outcome === "ok");

      const noteLine = mapRecordNoteToLine({
        recordNote: { place: { file: authorisedFile.value, index: 2 }, note },
      });

      expect(noteLine).toEqual(line);
    },
  );

  it("names a debt that records no count by its place, its symptom and its file, and the command that writes one", () => {
    const paths = everyOk({
      entries: [DEBT_FILE, "src/adapters/stripe-webhook.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, webhookFile] = paths.value;
    const debt: Debt = {
      kind: "debt",
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      reach: { reaches: "whole-symptom" },
      file: webhookFile,
      holding: { held: "stated" },
    };

    const noteLine = mapRecordNoteToLine({
      recordNote: { place: { file: debtFile, index: 2 }, note: { kind: "count-missing", debt } },
    });

    expect(noteLine).toEqual(
      expect.stringMatching(
        /^hone-records\/debt\/claimed-type\.json records\[2\] count-missing: .*\bclaimed-type\b.*\bsrc\/adapters\/stripe-webhook\.ts\b.*\bhone record-debt\b/u,
      ),
    );
  });
});

describe("carriedLine", () => {
  it("names a carried record, its standing and what it lacks", () => {
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");

    const line = carriedLine({
      listing: {
        place: { file: authorisedFile.value, index: 2 },
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "unjudged", cause: "base-not-measured" },
      },
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^hone-records\/authorised-locations\/claimed-type\.json records\[2\] unjudged .*\bcase, owes, whyChain$/u,
      ),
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
