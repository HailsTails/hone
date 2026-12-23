import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes } from "../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { ScriptOptionCause } from "../../../../domain/runner/runner-result-types.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import {
  type CheckSubject,
  type PackageScriptsReader,
  createPackageScriptsReader,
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
import { readOxlintIgnorePattern } from "./toolchain/configured-oxlint.ts";
import type { OxlintToolchain } from "./toolchain/oxlint-toolchain.ts";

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
    {
      name: "--ignore-pattern",
      arity: "takes-value",
      reach: "every-rule",
      judgement: "by-ignore-pattern",
    },
  ],
  selectNamedRules: selectRuleIds,
  suppressionLocationOptions: [],
};

type ScriptScope = {
  readonly repoRoot: AbsolutePath;
  readonly scopes: readonly ProjectionScope[];
  readonly resolveCli: () => OxlintToolchain;
  readonly disableConfiguration: string;
};

type OptionCause = Result<ScriptOptionCause | { readonly kind: "keeps-scope" }, RunnerFailure>;

const WEAKENS: OptionCause = { outcome: "ok", value: { kind: "weakens-run" } };
const KEEPS_SCOPE: OptionCause = { outcome: "ok", value: { kind: "keeps-scope" } };

const readPatternCause = (request: {
  readonly repoRoot: AbsolutePath;
  readonly baseSegments: readonly string[];
  readonly files: readonly string[];
  readonly resolveCli: () => OxlintToolchain;
  readonly disableConfiguration: string;
  readonly pattern: string;
}): OptionCause => {
  if (request.files.length === 0) return WEAKENS;
  const folder = path.resolve({
    path: path.join({ segments: [request.repoRoot, ...request.baseSegments] }),
  });
  if (folder.outcome === "failed") return WEAKENS;
  const cli = request.resolveCli();
  if (cli.outcome === "failed") return cli;
  const effect = readOxlintIgnorePattern({
    cli: cli.value,
    folder: folder.value,
    config: request.disableConfiguration,
    files: request.files,
    pattern: request.pattern,
  });
  if (effect.outcome === "failed") return effect;
  return effect.value === "omits-files" ? WEAKENS : KEEPS_SCOPE;
};

const readOptionCause = (
  request: ScriptScope & { readonly option: ScriptOption<CheckSubject> },
): OptionCause => {
  const { option } = request;
  if (option.effect.kind === "weakens" || option.settlement.kind === "unresolved") return WEAKENS;
  if (option.settlement.kind === "not-plain")
    return { outcome: "ok", value: { ...option.settlement.reason, command: option.command } };

  const baseSegments = option.location.split("/").slice(0, -1);
  const folder = baseSegments.join("/");
  const prefix = folder === "" ? "" : `${folder}/`;
  const affected = request.scopes.filter(({ files }) =>
    files.some((file) => file.startsWith(prefix)),
  );
  if (option.effect.kind === "names-config") {
    const expected = repoPathResolved({ baseSegments, path: option.effect.config });
    return expected.outcome === "ok" &&
      affected.length > 0 &&
      affected.every(({ config }) => config === expected.value)
      ? KEEPS_SCOPE
      : WEAKENS;
  }
  return readPatternCause({
    ...request,
    baseSegments,
    files: affected.flatMap(({ files }) =>
      files.filter((file) => file.startsWith(prefix)).map((file) => file.slice(prefix.length)),
    ),
    pattern: option.effect.pattern,
  });
};

const readScriptExceptions = (
  request: ScriptScope & {
    readonly read: PackageScriptsReader;
    readonly packagePath: RepoPath;
    readonly rules: readonly ProjectionRule[];
  },
): Result<readonly CheckNativeException[], RunnerFailure> => {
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
  const options = gatheredOutcomes({
    outcomes: scan.value.scriptOptions.map(
      (option): Result<readonly CheckNativeException[], RunnerFailure> => {
        const judgement = readOptionCause({ ...request, option });
        if (judgement.outcome === "failed") return judgement;
        const cause = judgement.value;
        return {
          outcome: "ok",
          value:
            cause.kind === "keeps-scope"
              ? []
              : option.exceptions.map((exception) => ({
                  ...exception,
                  cause,
                })),
        };
      },
    ),
  });
  return options.outcome === "failed"
    ? options
    : {
        outcome: "ok",
        value: [...options.value, ...unreadableScriptExceptions({ scan: scan.value })],
      };
};

export const readOxlintScriptExceptions = (
  request: ScriptScope &
    Pick<NamedEngineRunRequest, "trackedPaths"> & {
      readonly fileText: Pick<FileTextPort, "read">;
      readonly rules: readonly ProjectionRule[];
    },
): Result<readonly CheckNativeException[], RunnerFailure> => {
  const read = createPackageScriptsReader({ ...request, path });
  return gatheredOutcomes({
    outcomes: trackedPackagePaths(request.trackedPaths).map((packagePath) =>
      readScriptExceptions({ ...request, read, packagePath }),
    ),
  });
};
