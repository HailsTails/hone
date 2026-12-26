import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding, LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { EslintPieceSettings } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { mapRuleOptionsToTypeNeed } from "../../../protocol/plugin-settings/naming-type-filter.ts";
import { ESLINT_MECHANISM } from "../hone-plugin/check-rule-id.ts";
import { readEslintCheckOptions } from "./check-options.ts";
import { createEslintPieceSettings } from "./eslint-piece-settings.ts";
import { mapReusedRuleFailureToText } from "./reused-rule-failure-text.ts";

export type EslintBinding = {
  readonly binding: LintCheckBinding;
  readonly settings: EslintPieceSettings;
};

export type EslintBindingFailure = Extract<PieceFailure, { readonly kind: "piece-invalid" }>;

export const createBindingFailure = (request: {
  readonly binding: LintCheckBinding;
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: EslintBindingFailure } => ({
  outcome: "failed",
  error: {
    kind: "piece-invalid",
    pieceRoot: request.binding.pieceRoot,
    detail: request.detail,
  },
});

export const createEslintBinding = (request: {
  readonly binding: LintCheckBinding;
}): Result<EslintBinding, EslintBindingFailure> => {
  const { binding } = request;
  const settings = createEslintPieceSettings({
    settings: binding.settings,
    edition: binding.edition,
  });
  if (settings.outcome === "failed") {
    return createBindingFailure({ binding, detail: settings.error });
  }
  const { reuses, rule } = settings.value;
  const options = readEslintCheckOptions({ ...binding, settings: settings.value });
  return (reuses === "typescript-eslint" || reuses === "typescript-eslint-extended") &&
    mapRuleOptionsToTypeNeed({ rule, options }) === "needs-types"
    ? createBindingFailure({
        binding,
        detail: mapReusedRuleFailureToText({ failure: { kind: "rule-needs-types", reuses, rule } }),
      })
    : { outcome: "ok", value: { binding, settings: settings.value } };
};

export const createEslintBindings = (request: {
  readonly bindings: readonly CheckBinding[];
}): Result<readonly EslintBinding[], EslintBindingFailure> =>
  gatheredOutcomes({
    outcomes: request.bindings
      .filter((binding): binding is LintCheckBinding => binding.engine === ESLINT_MECHANISM)
      .map((binding) => listedOutcome({ outcome: createEslintBinding({ binding }) })),
  });
