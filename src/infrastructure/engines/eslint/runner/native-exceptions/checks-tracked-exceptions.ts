import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { ScriptOptionCause } from "../../../../../domain/runner/runner-result-types.ts";
import type { SelectedNamedCheck } from "../checks-runner/checks-run-types.ts";
import { filesNamed, repositoryDirectoryOf } from "../config-roots/checks-paths.ts";
import {
  type CheckSubject,
  type PackageJsonScan,
  type PackageScriptsReader,
  type ScannedRule,
  type ScriptOption,
  type ScriptOptionException,
  mapScriptsToScan,
  trackedPackagePaths,
  unreadableScriptExceptions,
} from "./package-script-scanner.ts";
import type { OptionVerdict, ScriptOptionJudge } from "./script-option-effect.ts";
import {
  type SuppressionException,
  type SuppressionsReader,
  mapSuppressionsToExceptions,
} from "./suppressions-scanner.ts";

type Outcome<Value> = Result<Value, RunnerFailure>;
type TrackedException =
  | SuppressionException
  | (ScriptOptionException & { readonly cause: ScriptOptionCause });

const SUPPRESSIONS_FILE_NAME = "eslint-suppressions.json";

const readSuppressionsExceptions = (request: {
  readonly suppressionsAt: SuppressionsReader;
  readonly location: RepoPath;
  readonly keysRelativeTo: RepoPath | "repo-root";
  readonly selectedRules: readonly ScannedRule<CheckSubject>[];
}): Outcome<readonly TrackedException[]> => {
  const suppressions = request.suppressionsAt({ location: request.location });
  return suppressions.outcome === "failed"
    ? suppressions
    : mapSuppressionsToExceptions({
        location: request.location,
        keysRelativeTo: request.keysRelativeTo,
        suppressions: suppressions.value,
        selectedRules: request.selectedRules,
      });
};

const causeOf = (request: {
  readonly verdict: OptionVerdict;
  readonly option: Pick<ScriptOption, "command">;
}): ScriptOptionCause | undefined => {
  switch (request.verdict.kind) {
    case "weakens":
      return { kind: "weakens-run" };
    case "not-plain":
      return { ...request.verdict.reason, command: request.option.command };
    case "weakens-nothing":
      return undefined;
  }
};

const mapScriptOptionToExceptions = (request: {
  readonly option: ScriptOption;
  readonly judge: ScriptOptionJudge;
}): Promise<Outcome<readonly TrackedException[]>> =>
  request.judge({ option: request.option }).then((verdict) => {
    if (verdict.outcome === "failed") {
      return verdict;
    }
    const cause = causeOf({ verdict: verdict.value, option: request.option });
    return {
      outcome: "ok",
      value:
        cause === undefined
          ? []
          : request.option.exceptions.map((exception): TrackedException => ({
              ...exception,
              cause,
            })),
    };
  });

const mapScanToScriptExceptions = (request: {
  readonly scan: PackageJsonScan;
  readonly judge: ScriptOptionJudge;
}): Promise<Outcome<readonly TrackedException[]>> =>
  Promise.all(
    request.scan.scriptOptions.map((option) =>
      mapScriptOptionToExceptions({ option, judge: request.judge }),
    ),
  ).then((outcomes) => gatheredOutcomes({ outcomes }));

const readScannedPackageExceptions = (request: {
  readonly suppressionsAt: SuppressionsReader;
  readonly packagePath: RepoPath;
  readonly scan: PackageJsonScan;
  readonly selectedRules: readonly ScannedRule<CheckSubject>[];
  readonly judge: ScriptOptionJudge;
}): Promise<Outcome<readonly TrackedException[]>> =>
  mapScanToScriptExceptions(request).then((scriptExceptions) =>
    gatheredOutcomes({
      outcomes: [
        scriptExceptions,
        { outcome: "ok", value: unreadableScriptExceptions({ scan: request.scan }) },
        ...request.scan.suppressionsLocations.map((scripted) =>
          readSuppressionsExceptions({
            suppressionsAt: request.suppressionsAt,
            location: scripted.location,
            keysRelativeTo: repositoryDirectoryOf({ path: request.packagePath }),
            selectedRules: request.selectedRules,
          }),
        ),
      ],
    }),
  );

const readPackageJsonExceptions = (request: {
  readonly packageScriptsAt: PackageScriptsReader;
  readonly suppressionsAt: SuppressionsReader;
  readonly packagePath: RepoPath;
  readonly selectedRules: readonly ScannedRule<CheckSubject>[];
  readonly judge: ScriptOptionJudge;
}): Promise<Outcome<readonly TrackedException[]>> => {
  const scripts = request.packageScriptsAt({ packagePath: request.packagePath });
  if (scripts.outcome === "failed") {
    return Promise.resolve(scripts);
  }
  const scan = mapScriptsToScan({
    path: request.packagePath,
    scripts: scripts.value,
    selectedRules: request.selectedRules,
  });
  return scan.outcome === "failed"
    ? Promise.resolve(scan)
    : readScannedPackageExceptions({ ...request, scan: scan.value });
};

export type TrackedRequest = {
  readonly packageScriptsAt: PackageScriptsReader;
  readonly suppressionsAt: SuppressionsReader;
  readonly trackedPaths: readonly RepoPath[];
  readonly judge: ScriptOptionJudge;
};

const readTrackedExceptions = (
  request: TrackedRequest & { readonly selectedRules: readonly ScannedRule<CheckSubject>[] },
): Promise<Outcome<readonly TrackedException[]>> =>
  Promise.all([
    ...filesNamed({ trackedPaths: request.trackedPaths, name: SUPPRESSIONS_FILE_NAME }).map(
      (location) =>
        Promise.resolve(
          readSuppressionsExceptions({
            ...request,
            location,
            keysRelativeTo: repositoryDirectoryOf({ path: location }),
          }),
        ),
    ),
    ...trackedPackagePaths(request.trackedPaths).map((packagePath) =>
      readPackageJsonExceptions({ ...request, packagePath }),
    ),
  ]).then((outcomes) => gatheredOutcomes({ outcomes }));

export const readTrackedNamedExceptions = (
  request: TrackedRequest & { readonly selected: readonly SelectedNamedCheck[] },
): Promise<Outcome<readonly CheckNativeException[]>> =>
  Promise.all(
    request.selected.map(({ ruleId, address }) =>
      readTrackedExceptions({
        ...request,
        selectedRules: [{ ruleId, subject: { check: address } }],
      }),
    ),
  ).then((outcomes) => gatheredOutcomes({ outcomes }));
