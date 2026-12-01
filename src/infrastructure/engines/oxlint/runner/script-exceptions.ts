import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes } from "../../../../domain/gathered-outcomes.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { ScriptOptionCause } from "../../../../domain/runner/runner-result-types.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import {
  type CheckSubject,
  type PackageScriptsReader,
  packageScriptsReaderOf,
  repoPathResolved,
  scannedScriptsFor,
  type ScriptOption,
  type ScriptVocabulary,
  type SelectNamedRules,
  trackedPackagePaths,
  unreadableScriptExceptions,
} from "../../package-scripts/package-script-scanner.ts";
import type { ProjectionRule } from "./projection/oxlint-projection.ts";
import type { ProjectionScope } from "./projection/scopes.ts";

const path = createDefaultPathPort({});

const selectRuleIds: SelectNamedRules = ({ value: spelling, selectedRuleIds }) =>
  selectedRuleIds.filter(
    (id) =>
      id === spelling ||
      ((id.startsWith("eslint/") || id.startsWith("typescript/")) &&
        id.slice(id.indexOf("/") + 1) === spelling),
  );

const OXLINT_SCRIPTS: ScriptVocabulary = {
  launchers: { names: ["oxlint", "oxlint.cmd", "oxlint.exe", "oxlint.js"], packageName: "oxlint" },
  weakeningOptions: [
    { name: "-A", arity: "takes-value", reach: "named-rules", judgement: "weakens" },
    { name: "--allow", arity: "takes-value", reach: "named-rules", judgement: "weakens" },
    { name: "-c", arity: "takes-value", reach: "every-rule", judgement: "by-config" },
    { name: "--config", arity: "takes-value", reach: "every-rule", judgement: "by-config" },
  ],
  selectNamedRules: selectRuleIds,
  suppressionLocationOptions: [],
};

const resolveConfiguredScope = (request: {
  readonly option: ScriptOption<CheckSubject>;
  readonly scopes: readonly ProjectionScope[];
}): RepoPath | undefined => {
  if (request.option.effect.kind !== "names-config" || request.option.settlement.kind !== "settled")
    return undefined;
  const baseSegments = request.option.location.split("/").slice(0, -1);
  const folder = baseSegments.join("/");
  const expected = repoPathResolved({ baseSegments, path: request.option.effect.config });
  if (expected.outcome === "failed") return undefined;
  const scopes = request.scopes.filter(({ files }) =>
    files.some((file) => folder === "" || file.startsWith(`${folder}/`)),
  );
  return scopes.length > 0 && scopes.every(({ config }) => config === expected.value)
    ? expected.value
    : undefined;
};

const readOptionCause = (request: {
  readonly option: ScriptOption<CheckSubject>;
  readonly scopes: readonly ProjectionScope[];
}): ScriptOptionCause | undefined => {
  const { option } = request;
  if (option.effect.kind === "weakens" || option.settlement.kind === "unresolved")
    return { kind: "weakens-run" };
  if (option.settlement.kind === "not-plain")
    return { ...option.settlement.reason, command: option.command };
  return resolveConfiguredScope(request) === undefined ? { kind: "weakens-run" } : undefined;
};

const readScriptExceptions = (request: {
  readonly read: PackageScriptsReader;
  readonly packagePath: RepoPath;
  readonly rules: readonly ProjectionRule[];
  readonly scopes: readonly ProjectionScope[];
}): Result<readonly CheckNativeException[], RunnerFailure> => {
  const scripts = request.read({ packagePath: request.packagePath });
  if (scripts.outcome === "failed") return scripts;
  const scan = scannedScriptsFor<CheckSubject>({
    path: request.packagePath,
    scripts: scripts.value,
    selectedRules: request.rules.map(({ binding, rule }) => ({
      ruleId: rule.id,
      subject: { check: binding.address },
    })),
    vocabulary: OXLINT_SCRIPTS,
  });
  if (scan.outcome === "failed") return scan;
  return {
    outcome: "ok",
    value: [
      ...scan.value.scriptOptions.flatMap((option) => {
        const cause = readOptionCause({ option, scopes: request.scopes });
        return cause === undefined
          ? []
          : option.exceptions.map((exception) => ({ ...exception, cause }));
      }),
      ...unreadableScriptExceptions({ scan: scan.value }),
    ],
  };
};

export const readOxlintScriptExceptions = (
  request: Pick<NamedEngineRunRequest, "repoRoot" | "trackedPaths"> & {
    readonly fileText: Pick<FileTextPort, "read">;
    readonly rules: readonly ProjectionRule[];
    readonly scopes: readonly ProjectionScope[];
  },
): Result<readonly CheckNativeException[], RunnerFailure> => {
  const read = packageScriptsReaderOf({ ...request, path });
  return gatheredOutcomes({
    outcomes: trackedPackagePaths(request.trackedPaths).map((packagePath) =>
      readScriptExceptions({ read, packagePath, rules: request.rules, scopes: request.scopes }),
    ),
  });
};
