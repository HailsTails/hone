import { z } from "zod";

import type { ProjectionRuleInput } from "../../../application/ports/engine/projection-steps.ts";
import type { Result } from "../../../domain/result.ts";
import { resolveCheckOptions } from "../../../domain/rule-set/check-options.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../../domain/runner/runner-module-types.ts";
import { eslintPieceSettingsSchema } from "../../engines/protocol/plugin-settings/eslint-piece-settings-schema.ts";
import type { EslintPieceSettings } from "../../engines/protocol/plugin-settings/eslint-piece-settings-types.ts";
import { createNamespaceOwnershipRefusal } from "../../engines/protocol/plugin-settings/plugin-namespace.ts";

export type SelectedClause = {
  readonly clause: RunnerClause;
  readonly ruleId: string;
  readonly rule: ProjectionRuleInput;
};

const createPieceInvalid = (request: {
  readonly clause: RunnerClause;
  readonly detail: string;
}): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: {
    kind: "piece-invalid",
    pieceRoot: request.clause.pieceRoot,
    detail: { kind: "unconverted", text: request.detail },
  },
});

const createRuleInput = (request: {
  readonly clause: RunnerClause;
  readonly settings: EslintPieceSettings;
}): ProjectionRuleInput => ({
  pieceRoot: request.clause.pieceRoot,
  settings: request.clause.settings,
  edition: request.clause.edition,
  checkOptions:
    request.settings.authoredCheck === undefined
      ? { kind: "piece" }
      : resolveCheckOptions({
          address: request.settings.authoredCheck,
          ruleSet: request.clause.address.ruleSet,
          edition: request.clause.edition,
        }).checkOptions,
});

export const selectClause = (request: {
  readonly clause: RunnerClause;
}): Result<SelectedClause, RunnerFailure> => {
  const settings = eslintPieceSettingsSchema.safeParse(request.clause.settings);
  if (!settings.success) {
    return createPieceInvalid({ ...request, detail: z.prettifyError(settings.error) });
  }
  const refusal = createNamespaceOwnershipRefusal({
    ruleSet: request.clause.address.ruleSet,
    pluginNamespace: settings.data.pluginNamespace,
  });
  return refusal === undefined
    ? {
        outcome: "ok",
        value: {
          clause: request.clause,
          ruleId: `${settings.data.pluginNamespace}/${settings.data.rule}`,
          rule: createRuleInput({ clause: request.clause, settings: settings.data }),
        },
      }
    : createPieceInvalid({ ...request, detail: refusal });
};
