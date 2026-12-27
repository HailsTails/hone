import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import {
  commandLineOptionsOf as readWeakeningOptions,
  type PackageJsonScan as ScriptScan,
  type PackageScriptScanRequest,
  readScriptInvocations,
  type CheckSubject,
  type ScriptOption as ScannedOption,
  type ScriptOptionException as ScannedException,
  scannedScriptsFor as scanWithVocabulary,
  type ScriptInvocation,
  type ScriptVocabulary,
  suppressionsLocationValuesOf as readSuppressionsLocations,
  type WeakeningOption,
  type WeakeningSpec,
} from "../../../package-scripts/package-script-scanner.ts";

export {
  type CheckSubject,
  type NotPlainReason,
  type OptionEffect,
  type PackageScripts,
  type PackageScriptsReader,
  createPackageScriptsReader,
  repoPathResolved,
  type ScannedRule,
  scriptCommandsOf,
  type ScriptException,
  type Settlement,
  trackedPackagePaths,
  unreadableScriptExceptions,
} from "../../../package-scripts/package-script-scanner.ts";

export type PackageJsonScan = ScriptScan<CheckSubject>;
export type ScriptOption = ScannedOption<CheckSubject>;
export type ScriptOptionException = ScannedException<CheckSubject>;

const RULE_VALUE_SEPARATORS = /[,:]/;

const SURROUNDING_QUOTES = /^(["'])(?<inner>.*)\1$/;

const WEAKENING_OPTIONS: readonly WeakeningSpec[] = [
  { name: "--rule", arity: "takes-value", reach: "named-rules", judgement: "weakens" },
  { name: "--suppress-rule", arity: "takes-value", reach: "named-rules", judgement: "weakens" },
  { name: "--suppress-all", arity: "flag", reach: "every-rule", judgement: "weakens" },
  {
    name: "--ignore-pattern",
    arity: "takes-value",
    reach: "every-rule",
    judgement: "by-ignore-pattern",
  },
  { name: "-c", arity: "takes-value", reach: "every-rule", judgement: "by-config" },
  { name: "--config", arity: "takes-value", reach: "every-rule", judgement: "by-config" },
  { name: "--no-config-lookup", arity: "flag", reach: "every-rule", judgement: "weakens" },
  { name: "--parser", arity: "takes-value", reach: "every-rule", judgement: "weakens" },
  { name: "--parser-options", arity: "takes-value", reach: "every-rule", judgement: "weakens" },
  { name: "--plugin", arity: "takes-value", reach: "every-rule", judgement: "weakens" },
];

const ruleIdsNamedBy = (request: {
  readonly value: string;
  readonly selectedRuleIds: readonly string[];
}): readonly string[] => {
  const named = request.value
    .split(RULE_VALUE_SEPARATORS)
    .map((part) => part.trim())
    .map((part) => SURROUNDING_QUOTES.exec(part)?.groups?.["inner"] ?? part);
  return request.selectedRuleIds.filter((ruleId) => named.includes(ruleId));
};

const ESLINT_SCRIPTS: ScriptVocabulary = {
  launchers: { names: ["eslint", "eslint.js", "eslint.cmd", "eslint_d"], packageName: "eslint" },
  weakeningOptions: WEAKENING_OPTIONS,
  selectNamedRules: ruleIdsNamedBy,
  suppressionLocationOptions: ["--suppressions-location"],
};

export const eslintInvocationsInScript = (request: {
  readonly script: string;
}): readonly ScriptInvocation[] =>
  readScriptInvocations({ ...request, launchers: ESLINT_SCRIPTS.launchers });

export const commandLineOptionsOf = (request: {
  readonly invocation: ScriptInvocation;
  readonly selectedRuleIds: readonly string[];
}): readonly WeakeningOption[] => readWeakeningOptions({ ...request, vocabulary: ESLINT_SCRIPTS });

export const suppressionsLocationValuesOf = (request: {
  readonly invocation: ScriptInvocation;
}): readonly string[] =>
  readSuppressionsLocations({
    ...request,
    names: ESLINT_SCRIPTS.suppressionLocationOptions,
  });

export const mapScriptsToScan = (
  request: PackageScriptScanRequest<CheckSubject>,
): Result<PackageJsonScan, RunnerFailure> =>
  scanWithVocabulary({ ...request, vocabulary: ESLINT_SCRIPTS });
