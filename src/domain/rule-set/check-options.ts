import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { FileCasing, IdentifierCasingChoices } from "../settings/casing.ts";
import { mapEditionToReach } from "./edition-reach.ts";
import type { Edition } from "./edition-types.ts";
import { createNamingPatterns, type NamingPatterns } from "./naming-patterns.ts";
import { createRuleSetFacts } from "./rule-set-facts.ts";
import type { RuleSetIdentity, TeamRuleSet, ToolRuleSet } from "./rule-set-identity-types.ts";

export type NamingOptions = {
  readonly kind: "naming-convention";
  readonly exceptions: readonly (
    | "quoted-members"
    | "underscore-prefixed-unused"
    | "destructuring"
    | "imports"
    | "overrides"
  )[];
  readonly patterns: NamingPatterns;
};

export type StaticMembersOptions = {
  readonly kind: "static-members-only";
  readonly allowedClassKinds: readonly ("empty" | "constructor-only" | "has-decorator")[];
};

type RejectedAssertion = "asserted-value" | "asserted-assignment";

export const nonNullAssertionMessage: Readonly<Record<RejectedAssertion, string>> = {
  "asserted-value":
    "A non-null assertion claims a value the compiler cannot see; narrow it with a check instead.",
  "asserted-assignment":
    "A definite assignment assertion claims an assignment the compiler cannot see; initialise the binding instead.",
};

export type HoneCheckOptions =
  | NamingOptions
  | StaticMembersOptions
  | { readonly kind: "filename-case"; readonly casings: readonly FileCasing[] }
  | {
      readonly kind: "parameter-count";
      readonly maximumSlots: number;
      readonly voidReceiver: "count" | "exclude";
    }
  | {
      readonly kind: "parameter-reassignment";
      readonly assignments: "binding" | "binding-and-properties";
    }
  | {
      readonly kind: "non-null-assertions";
      readonly rejects: readonly RejectedAssertion[];
    }
  | {
      readonly kind: "skipped-tests";
      readonly coverage: "skips-and-fixmes" | "including-conditional-and-todo";
    };

export const createNamingOptions = (choices: IdentifierCasingChoices): NamingOptions => ({
  kind: "naming-convention",
  exceptions: [
    "quoted-members",
    "underscore-prefixed-unused",
    "destructuring",
    "imports",
    "overrides",
  ],
  patterns: createNamingPatterns(choices),
});

const fixedOptions: Readonly<Partial<Record<CheckAddressText, HoneCheckOptions>>> = {
  "positional-parameters#parameter-count": {
    kind: "parameter-count",
    maximumSlots: 2,
    voidReceiver: "count",
  },
  "rebinding#parameter-reassignment": { kind: "parameter-reassignment", assignments: "binding" },
  "authored-class-or-this#static-members-only": {
    kind: "static-members-only",
    allowedClassKinds: ["empty", "constructor-only", "has-decorator"],
  },
  "claimed-type#non-null-assertions": {
    kind: "non-null-assertions",
    rejects: ["asserted-value", "asserted-assignment"],
  },
  "name-off-its-casing#naming-convention": createNamingOptions({}),
};

export type CheckOptionBinding =
  | {
      readonly ruleSet: ToolRuleSet;
      readonly checkOptions: HoneCheckOptions | { readonly kind: "piece" };
    }
  | {
      readonly ruleSet: TeamRuleSet;
      readonly checkOptions: { readonly kind: "piece" };
    };

export const resolveCheckOptions = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly address: CheckAddressText;
  readonly edition: Edition;
}): CheckOptionBinding => {
  const facts = createRuleSetFacts({ ruleSet: request.ruleSet });
  if (facts.checks === "pieces") {
    return { ruleSet: facts.ruleSet, checkOptions: { kind: "piece" } };
  }
  const { ruleSet } = facts;
  if (request.address === "test-switched-off#skipped-tests") {
    const coverage =
      mapEditionToReach({ edition: request.edition, introducedIn: "2" }) === "reached"
        ? "including-conditional-and-todo"
        : "skips-and-fixmes";
    return { ruleSet, checkOptions: { kind: "skipped-tests", coverage } };
  }
  return { ruleSet, checkOptions: fixedOptions[request.address] ?? { kind: "piece" } };
};
