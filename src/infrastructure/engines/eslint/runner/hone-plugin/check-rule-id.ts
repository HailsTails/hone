import {
  type AddressedCheck,
  mapCheckToAddressText,
} from "../../../../../domain/language-layer/check-address-text.ts";
import { qualifiedCheckAddressOf } from "../../../../../domain/language-layer/check-address.ts";
import { mapCheckToEngineBinding } from "../../../../../domain/language-layer/rule-content.ts";
import type { CheckAddress } from "../../../../../domain/language-layer/symptom-catalogue.ts";
import type { EngineId } from "../../../../../domain/rule-set/identifier-types.ts";
import type { RuleSetIdentity } from "../../../../../domain/rule-set/rule-set-identity-types.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/upgrade/clause-address-types.ts";

export type PluginCheck = AddressedCheck & {
  readonly symptom: {
    readonly name: string;
    readonly title: string;
    readonly ruleSet: RuleSetIdentity;
  };
  readonly engines: readonly { readonly name: EngineId }[];
};

export type RuledCheck = PluginCheck & { readonly clause?: ClauseAddress };

export type CheckOfRuleId<Checked> =
  | { readonly found: "check"; readonly check: Checked }
  | { readonly found: "none" };

export const CHECKS_PLUGIN_NAMESPACE = TOOL_IDENTITY.ownRuleSet;

export const ESLINT_MECHANISM: Extract<EngineId, "eslint"> = "eslint";

const RULE_ID_PREFIX = `${CHECKS_PLUGIN_NAMESPACE}/`;

export const checkRuleIdOf = (request: { readonly check: AddressedCheck }): string =>
  `${RULE_ID_PREFIX}${mapCheckToAddressText(request)}`;

export const mapCheckToEslintRun = (request: {
  readonly check: Pick<PluginCheck, "engines">;
}): "eslint" | "elsewhere" =>
  mapCheckToEngineBinding({ check: request.check, engine: ESLINT_MECHANISM }) === "bound"
    ? "eslint"
    : "elsewhere";

export const createEslintRunChecks = <
  Each extends CheckAddress & Pick<PluginCheck, "engines">,
>(request: {
  readonly checks: readonly Each[];
}): ReadonlyMap<string, Each> =>
  new Map(
    request.checks
      .filter((check) => mapCheckToEslintRun({ check }) === "eslint")
      .map((check) => [qualifiedCheckAddressOf({ check }), check]),
  );

export const checkOfRuleId = <Checked extends PluginCheck>(request: {
  readonly checks: readonly Checked[];
  readonly ruleId: string;
}): CheckOfRuleId<Checked> => {
  const check = request.checks.find(
    (candidate) =>
      mapCheckToEslintRun({ check: candidate }) === "eslint" &&
      checkRuleIdOf({ check: candidate }) === request.ruleId,
  );
  return check === undefined ? { found: "none" } : { found: "check", check };
};

export const eslintRuleIdsOf = (request: {
  readonly checks: readonly PluginCheck[];
}): readonly string[] =>
  request.checks
    .filter((check) => mapCheckToEslintRun({ check }) === "eslint")
    .map((check) => checkRuleIdOf({ check }));
