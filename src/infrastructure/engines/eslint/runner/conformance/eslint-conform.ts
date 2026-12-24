import { z } from "zod";

import type {
  ModuleLoad,
  ModuleLoaderPort,
} from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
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
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import { refuseAlongsideCases } from "../../../protocol/checks/single-file-cases.ts";
import type {
  EslintPieceSettings,
  RuleOptions,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { readEslintCheckOptions } from "../pieces/check-options.ts";
import { createEslintPieceSettings } from "../pieces/eslint-piece-settings.ts";
import {
  eslintPluginModuleSchema,
  type LoadedEslintPlugin,
} from "../pieces/eslint-plugin-schema.ts";
import { mapPiecePluginFailureToText, readPiecePlugin } from "../pieces/piece-plugin.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";

export type Outcome<Value> = Result<Value, RunnerFailure>;

export type ParsedPlugin = Result<LoadedEslintPlugin, { readonly detail: string }>;

export const pieceInvalid = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.pieceRoot, detail: request.detail },
});

export const parsedPluginOf = (request: { readonly loaded: ModuleLoad }): ParsedPlugin => {
  if (request.loaded.outcome === "failed") {
    return { outcome: "failed", error: { detail: request.loaded.error.detail } };
  }
  const parsed = eslintPluginModuleSchema.safeParse(request.loaded.value);
  if (!parsed.success) {
    return { outcome: "failed", error: { detail: z.prettifyError(parsed.error) } };
  }
  return { outcome: "ok", value: parsed.data.default };
};

const lintedSourceCases = async (request: {
  readonly selected: Outcome<{
    readonly plugin: LoadedEslintPlugin;
    readonly settings: EslintPieceSettings;
  }>;
  readonly cwd: AbsolutePath;
  readonly cases: readonly SourceCase[];
  readonly scope: CheckScope | undefined;
  readonly options: RuleOptions;
  readonly eslint: Pick<EslintPort, "lintSourceCases">;
}): Promise<Outcome<readonly CaseVerdict[]>> => {
  if (request.selected.outcome === "failed") {
    return request.selected;
  }
  const reach = Map.groupBy(request.cases, (sourceCase) =>
    mapFileToCheckReach({
      file: sourceCase.fileName,
      testFiles: DEFAULT_TEST_FILES,
      scope: request.scope,
    }),
  );
  const linted = await request.eslint.lintSourceCases({
    cwd: request.cwd,
    plugin: request.selected.value.plugin,
    pluginNamespace: request.selected.value.settings.pluginNamespace,
    rule: request.selected.value.settings.rule,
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

type EslintConformRequest = {
  readonly cases: readonly SourceCase[];
  readonly path: PathPort;
  readonly eslint: Pick<EslintPort, "lintSourceCases" | "reusedRuleSources">;
  readonly modules: ModuleLoaderPort;
};

export const runConformOnCheck = async (
  request: EslintConformRequest & { readonly binding: CheckBinding },
): Promise<Result<readonly CaseVerdict[], RunnerFailures>> => {
  const { binding } = request;
  const cases = refuseAlongsideCases(request);
  if (cases.outcome === "failed") return mapFailureToFailures(cases);
  if (binding.engine !== "eslint") {
    return mapFailureToFailures(
      pieceInvalid({ pieceRoot: binding.pieceRoot, detail: "Expected an ESLint check" }),
    );
  }
  const settings = createEslintPieceSettings({ settings: binding.settings });
  if (settings.outcome === "failed") {
    return mapFailureToFailures(
      pieceInvalid({ pieceRoot: binding.pieceRoot, detail: settings.error }),
    );
  }
  const cwd = absolutePathSchema.safeParse(binding.pieceRoot);
  if (!cwd.success) {
    return mapFailureToFailures(
      pieceInvalid({ pieceRoot: binding.pieceRoot, detail: z.prettifyError(cwd.error) }),
    );
  }
  const reusedRules = await request.eslint.reusedRuleSources.read({
    sources: settings.value.reuses === undefined ? [] : [settings.value.reuses],
  });
  if (reusedRules.outcome === "failed") return reusedRules;
  const plugin = await readPiecePlugin({
    ...request,
    reusedRules: reusedRules.value,
    settings: settings.value,
    pieceRoot: binding.pieceRoot,
  });
  if (plugin.outcome === "failed") {
    return mapFailureToFailures(
      pieceInvalid({
        pieceRoot: binding.pieceRoot,
        detail: mapPiecePluginFailureToText({ failure: plugin.error }),
      }),
    );
  }
  if (!Object.hasOwn(plugin.value.rules, settings.value.rule)) {
    return mapFailureToFailures(
      pieceInvalid({
        pieceRoot: binding.pieceRoot,
        detail: `the plugin has no rule named ${settings.value.rule}`,
      }),
    );
  }
  return lintedSourceCases({
    selected: { outcome: "ok", value: { plugin: plugin.value, settings: settings.value } },
    cwd: cwd.data,
    options: readEslintCheckOptions({
      settings: settings.value,
      edition: binding.edition,
      checkOptions: binding.checkOptions,
    }),
    cases: request.cases,
    scope: binding.scope,
    eslint: request.eslint,
  }).then(mapFailureToFailures);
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
