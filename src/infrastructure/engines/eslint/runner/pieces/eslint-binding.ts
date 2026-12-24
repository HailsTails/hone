import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding, LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { EslintPieceSettings } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { ESLINT_MECHANISM } from "../hone-plugin/check-rule-id.ts";
import { createEslintPieceSettings } from "./eslint-piece-settings.ts";

export type EslintBinding = {
  readonly binding: LintCheckBinding;
  readonly settings: EslintPieceSettings;
};

export type EslintBindingFailure = Extract<PieceFailure, { readonly kind: "piece-invalid" }>;

const createEslintBinding = (request: {
  readonly binding: LintCheckBinding;
}): Result<EslintBinding, EslintBindingFailure> => {
  const settings = createEslintPieceSettings({
    settings: request.binding.settings,
    edition: request.binding.edition,
  });
  return settings.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: request.binding.pieceRoot,
          detail: settings.error,
        },
      }
    : { outcome: "ok", value: { binding: request.binding, settings: settings.value } };
};

export const createEslintBindings = (request: {
  readonly bindings: readonly CheckBinding[];
}): Result<readonly EslintBinding[], EslintBindingFailure> =>
  gatheredOutcomes({
    outcomes: request.bindings
      .filter((binding): binding is LintCheckBinding => binding.engine === ESLINT_MECHANISM)
      .map((binding) => listedOutcome({ outcome: createEslintBinding({ binding }) })),
  });
