import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding, LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFault } from "../../../../../domain/runner/piece-fault.ts";
import {
  mapFailureToFailures,
  type RunnerFailure,
  type RunnerFailures,
} from "../../../../../domain/runner/runner-failure.ts";
import type {
  CaseVerdict,
  CheckCaseVerdict,
} from "../../../../../domain/runner/runner-result-types.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import { refuseAlongsideCases } from "../../../protocol/checks/single-file-cases.ts";
import type {
  EslintPieceSettings,
  RuleOptions,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { readEslintCheckOptions } from "../pieces/check-options.ts";
import { createEslintBinding } from "../pieces/eslint-binding.ts";
import type { LoadedEslintPlugin } from "../pieces/eslint-plugin-schema.ts";
import { type PiecePluginRequest, readPiecePlugin } from "../pieces/piece-plugin.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";

export type Outcome<Value> = Result<Value, RunnerFailure>;

export const createPieceInvalid = (request: {
  readonly pieceRoot: string;
  readonly fault: PieceFault;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.pieceRoot, detail: request.fault },
});

const lintReachedCases = async (request: {
  readonly plugin: LoadedEslintPlugin;
  readonly settings: EslintPieceSettings;
  readonly cwd: AbsolutePath;
  readonly cases: readonly SourceCase[];
  readonly scope: CheckScope | undefined;
  readonly options: RuleOptions;
  readonly eslint: Pick<EslintPort, "lintSourceCases">;
}): Promise<Outcome<readonly CaseVerdict[]>> => {
  const reach = Map.groupBy(request.cases, (sourceCase) =>
    mapFileToCheckReach({
      file: sourceCase.fileName,
      testFiles: DEFAULT_TEST_FILES,
      scope: request.scope,
    }),
  );
  const linted = await request.eslint.lintSourceCases({
    cwd: request.cwd,
    plugin: request.plugin,
    pluginNamespace: request.settings.pluginNamespace,
    rule: request.settings.rule,
    options: request.options,
    cases: reach.get("reached") ?? [],
  });
  if (linted.outcome === "failed") return linted;
  const outside = (reach.get("outside") ?? []).map((sourceCase) => ({
    caseName: sourceCase.name,
    flaggedLines: [],
  }));
  return { outcome: "ok", value: [...linted.value, ...outside] };
};

type ConformedPiece = {
  readonly binding: LintCheckBinding;
  readonly settings: EslintPieceSettings;
  readonly cwd: AbsolutePath;
};

const readConformedPiece = (request: {
  readonly binding: CheckBinding;
}): Result<ConformedPiece, PieceFault> => {
  const { binding } = request;
  const { address, engine, pieceRoot } = binding;
  if (binding.engine !== "eslint") {
    return {
      outcome: "failed",
      error: { kind: "check-on-another-engine", address, engine, runner: "eslint" },
    };
  }
  const eslintBinding = createEslintBinding({ binding });
  if (eslintBinding.outcome === "failed") {
    return { outcome: "failed", error: eslintBinding.error.detail };
  }
  const { settings } = eslintBinding.value;
  return isAbsolutePath(pieceRoot)
    ? { outcome: "ok", value: { binding, settings, cwd: pieceRoot } }
    : { outcome: "failed", error: { kind: "root-not-absolute" } };
};

const readPluginWithRule = async (
  request: PiecePluginRequest,
): Promise<Result<LoadedEslintPlugin, PieceFault>> => {
  const { rule } = request.settings;
  const plugin = await readPiecePlugin(request);
  return plugin.outcome === "ok" && !Object.hasOwn(plugin.value.rules, rule)
    ? { outcome: "failed", error: { kind: "piece-rule-missing", rule } }
    : plugin;
};

type EslintConformRequest = {
  readonly cases: readonly SourceCase[];
  readonly path: PathPort;
  readonly eslint: Pick<EslintPort, "lintSourceCases" | "reusedRuleSources">;
  readonly modules: ModuleLoaderPort;
};

export const runConformOnCheck = async (
  request: EslintConformRequest & { readonly binding: CheckBinding },
): Promise<Result<readonly CaseVerdict[], RunnerFailures>> => {
  const cases = refuseAlongsideCases(request);
  if (cases.outcome === "failed") return mapFailureToFailures(cases);
  const { eslint } = request;
  const { pieceRoot } = request.binding;
  const piece = readConformedPiece({ binding: request.binding });
  if (piece.outcome === "failed") {
    return mapFailureToFailures(createPieceInvalid({ pieceRoot, fault: piece.error }));
  }
  const { binding, settings, cwd } = piece.value;
  const reusedRules = await eslint.reusedRuleSources.read({
    sources: settings.reuses === undefined ? [] : [settings.reuses],
  });
  if (reusedRules.outcome === "failed") return reusedRules;
  const plugin = await readPluginWithRule({
    ...request,
    reusedRules: reusedRules.value,
    settings,
    pieceRoot,
  });
  if (plugin.outcome === "failed") {
    return mapFailureToFailures(createPieceInvalid({ pieceRoot, fault: plugin.error }));
  }
  const linted = await lintReachedCases({
    plugin: plugin.value,
    settings,
    cwd,
    options: readEslintCheckOptions({
      settings,
      edition: binding.edition,
      checkOptions: binding.checkOptions,
    }),
    cases: cases.value,
    scope: binding.scope,
    eslint,
  });
  return mapFailureToFailures(linted);
};

export const runConformOnChecks = async (
  request: EslintConformRequest & { readonly bindings: readonly CheckBinding[] },
): Promise<Result<readonly CheckCaseVerdict[], RunnerFailures>> => {
  const conformed = await Promise.all(
    request.bindings.map((binding) =>
      runConformOnCheck({ ...request, binding }).then(
        (verdicts): Result<readonly CheckCaseVerdict[], RunnerFailures> =>
          verdicts.outcome === "failed"
            ? verdicts
            : {
                outcome: "ok",
                value: verdicts.value.map((verdict) => ({ ...verdict, check: binding.address })),
              },
      ),
    ),
  );
  return gatheredOutcomes({ outcomes: conformed });
};
