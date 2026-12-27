import type { Result } from "../result.ts";
import { createRuleSetFacts } from "../rule-set/rule-set-facts.ts";
import { TOOL_IDENTITY } from "../rule-set/tool-identity.ts";
import { mapCheckToAddressText } from "./check-address-text.ts";
import {
  createRuleContent,
  listOwnedChecks,
  type RuleContent,
  type RuleSetContent,
} from "./rule-content.ts";
import type { Check, Symptom, SymptomCatalogue } from "./symptom-catalogue.ts";

export type RuleSetCatalogue = RuleSetContent<Check>;

export type RuleSetsInEffect = RuleContent<keyof Symptom, Check>;

export type SharedCheck = {
  readonly kind: "rule-sets-share-a-check";
  readonly check: string;
  readonly ruleSets: readonly [string, string];
};

const findSharedCheck = (request: {
  readonly listed: readonly RuleSetCatalogue[];
}): SharedCheck | undefined => {
  const held = listOwnedChecks({ catalogues: request.listed }).map(({ ruleSet, check }) => ({
    address: mapCheckToAddressText({ check }),
    owner: createRuleSetFacts({ ruleSet }).owner,
  }));
  const [shared] = held.flatMap((each) =>
    held
      .filter((other) => other.address === each.address && other.owner !== each.owner)
      .map((other): SharedCheck => ({
        kind: "rule-sets-share-a-check",
        check: each.address,
        ruleSets: [each.owner, other.owner],
      })),
  );
  return shared;
};

export const createContentInEffect = (request: {
  readonly tool: SymptomCatalogue;
  readonly teams: readonly RuleSetCatalogue[];
}): RuleSetsInEffect =>
  createRuleContent({
    catalogues: [{ ruleSet: TOOL_IDENTITY.ownRuleSet, catalogue: request.tool }, ...request.teams],
  });

export const createToolRuleSetInEffect = (request: {
  readonly tool: SymptomCatalogue;
}): RuleSetsInEffect => createContentInEffect({ tool: request.tool, teams: [] });

export const createRuleSetsInEffect = (request: {
  readonly tool: SymptomCatalogue;
  readonly listed: readonly RuleSetCatalogue[];
}): Result<RuleSetsInEffect, SharedCheck> => {
  const shared = findSharedCheck(request);
  if (shared !== undefined) {
    return { outcome: "failed", error: shared };
  }
  const teams = request.listed.filter(
    ({ ruleSet }) => createRuleSetFacts({ ruleSet }).read === "with-its-checks",
  );
  return { outcome: "ok", value: createContentInEffect({ tool: request.tool, teams }) };
};
