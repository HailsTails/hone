import type { NamedEngineRunRequest } from "../../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { listReportedSpecifics } from "../../../../../domain/runner/check-binding.ts";
import type {
  CheckHit,
  CheckMeasurement,
  CheckNativeException,
} from "../../../../../domain/runner/check-observations.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { mapSourceToLines } from "../../../../../domain/source-lines.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import { createSpanSpecifics } from "../../../protocol/reported-span/span-specifics.ts";
import { mapToShortRuleId } from "../selected-rule.ts";
import type {
  ConfiguredOxlintResult,
  OxlintOverride,
  runConfiguredOxlint,
} from "../toolchain/configured-oxlint.ts";
import {
  OXLINT_SUPPRESSIONS,
  readSuppressions,
  type SuppressionCounts,
} from "./bulk-suppressions.ts";
import { mapDisabledChecks } from "./inline.ts";
import type { ProjectionRule } from "./oxlint-projection.ts";
import type { PlannedProjection } from "./project.ts";
import { createScopeFilePath } from "./scopes.ts";

const path = createDefaultPathPort({});

type ScopeState = "current" | "missing" | "out-of-date" | "not-included" | "unconfigured";

export type ScopeOverriding = { readonly config: RepoPath; readonly override: OxlintOverride };

type ObservedScope = {
  readonly file: RepoPath;
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
  readonly nativeExceptions: readonly CheckNativeException[];
};

type EmptyState = Exclude<ScopeState, "not-included">;

export type ScopeObservation =
  | (ObservedScope & { readonly state: EmptyState })
  | (ObservedScope & {
      readonly state: "not-included";
      readonly overriding: ScopeOverriding | undefined;
    });

type ScopeRequest = Pick<NamedEngineRunRequest, "repoRoot" | "testFiles"> & {
  readonly scope: PlannedProjection;
  readonly rules: readonly ProjectionRule[];
  readonly fileText: Pick<FileTextPort, "read" | "exists">;
  readonly resolveCli: () => Result<string, RunnerFailure>;
  readonly disableConfiguration: string;
  readonly configured: typeof runConfiguredOxlint;
};

const createEmptyObservation = (
  request: ScopeRequest,
  state: EmptyState,
): Result<ScopeObservation, RunnerFailure> => ({
  outcome: "ok",
  value: {
    state,
    file: request.scope.file,
    hits: [],
    measured: [],
    inapplicable: [],
    nativeExceptions: [],
  },
});

type ScopeSource = {
  readonly file: RepoPath;
  readonly fileName: string;
  readonly source: string;
};

const readSource = (
  request: ScopeRequest & { readonly file: RepoPath },
): Result<ScopeSource, RunnerFailure> => {
  const read = request.fileText.read({
    path: path.join({ segments: [request.repoRoot, request.file] }),
  });
  return read.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "tool-failed", detail: `${request.file}: ${read.error.detail}` },
      }
    : {
        outcome: "ok",
        value: {
          file: request.file,
          fileName:
            request.scope.directory === undefined
              ? request.file
              : request.file.slice(request.scope.directory.length + 1),
          source: read.value,
        },
      };
};

const mapFileToReachedRules = (request: {
  readonly rules: readonly ProjectionRule[];
  readonly file: RepoPath;
  readonly testFiles: ScopeRequest["testFiles"];
}): readonly ProjectionRule[] =>
  request.rules.filter(
    ({ binding }) =>
      mapFileToCheckReach({
        file: request.file,
        testFiles: request.testFiles,
        scope: binding.scope,
      }) === "reached",
  );

const createOutsidePairs = (request: {
  readonly rules: readonly ProjectionRule[];
  readonly files: readonly RepoPath[];
  readonly reachedRules: (file: RepoPath) => readonly ProjectionRule[];
}): readonly CheckMeasurement[] => {
  const checks = new Set(request.rules.map(({ binding }) => binding.address));
  return request.files.flatMap((file) => {
    const reached = new Set(request.reachedRules(file).map(({ binding }) => binding.address));
    return [...checks.difference(reached)].map((check) => ({ file, check }));
  });
};

type SourceObservations = {
  readonly measured: readonly CheckMeasurement[];
  readonly exceptions: readonly CheckNativeException[];
};

const createSourceObservations = (request: {
  readonly sources: readonly ScopeSource[];
  readonly linted: ReadonlySet<string>;
  readonly suppressions: SuppressionCounts;
  readonly location: RepoPath;
  readonly reachedRules: (file: RepoPath) => readonly ProjectionRule[];
}): SourceObservations => {
  const measured: CheckMeasurement[] = [];
  const exceptions: CheckNativeException[] = [];
  request.sources.forEach(({ file, fileName }) => {
    const included = request.linted.has(fileName);
    const counts = request.suppressions[fileName];
    request.reachedRules(file).forEach(({ binding, rule }) => {
      const check = binding.address;
      const suppressionKey = mapToShortRuleId(rule.id);
      if (!included) exceptions.push({ kind: "ignore", file, check });
      else if ((counts?.[suppressionKey]?.count ?? 0) > 0) {
        exceptions.push({ kind: "suppression-entry", file, check, location: request.location });
      } else measured.push({ file, check });
    });
  });
  return { measured, exceptions };
};

const mapScopeObservations = (
  request: ScopeRequest & {
    readonly sources: readonly ScopeSource[];
    readonly observed: Extract<ConfiguredOxlintResult, { readonly state: "included" }>;
    readonly location: RepoPath;
    readonly suppressions: SuppressionCounts;
  },
): Result<ScopeObservation, RunnerFailure> => {
  const { scope, rules, sources, observed } = request;
  const linted = new Set(observed.linted);
  const reachedRules = (file: RepoPath): readonly ProjectionRule[] =>
    mapFileToReachedRules({ rules, file, testFiles: request.testFiles });
  const byRule = Map.groupBy(rules, ({ rule }) => rule.id);
  const byFileName = new Map(sources.map((source) => [source.fileName, source.file]));
  const disables: { file: RepoPath; line: number; text: string }[] = [];
  const unrequested: string[] = [];
  observed.disables.forEach(({ fileName, line, text }) => {
    const file = byFileName.get(fileName);
    if (file === undefined) unrequested.push(fileName);
    else disables.push({ file, line, text });
  });
  if (unrequested.length > 0) {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: `Oxlint reported a disable in an unrequested file: ${unrequested.join(", ")}`,
      },
    };
  }
  const { measured, exceptions } = createSourceObservations({
    sources,
    linted,
    suppressions: request.suppressions,
    location: request.location,
    reachedRules,
  });
  return {
    outcome: "ok",
    value: {
      state: "current",
      file: scope.file,
      hits: observed.sites.flatMap(({ rule, index, line, column, spanText }) => {
        const { file, source } = sources[index];
        const snippet = mapSourceToLines(source)[line - 1]?.trim() ?? "";
        const reached = new Set(reachedRules(file));
        return (byRule.get(rule) ?? [])
          .filter((entry) => reached.has(entry))
          .map(({ binding }) => ({
            check: binding.address,
            file,
            anchor: { line, column },
            snippet,
            ...createSpanSpecifics({ reported: listReportedSpecifics({ binding }), spanText }),
          }));
      }),
      measured,
      inapplicable: createOutsidePairs({ rules, files: scope.files, reachedRules }),
      nativeExceptions: [
        ...disables.flatMap(({ file, line, text }) =>
          mapDisabledChecks({ file, line, text, rules: reachedRules(file) }),
        ),
        ...exceptions,
      ],
    },
  };
};

const observeIncluded = (
  request: ScopeRequest & { readonly config: RepoPath },
): Result<ScopeObservation, RunnerFailure> => {
  const { scope, rules } = request;
  const read = gatheredOutcomes({
    outcomes: scope.files.map((file) =>
      listedOutcome({ outcome: readSource({ ...request, file }) }),
    ),
  });
  if (read.outcome === "failed") return read;
  const toolchain = request.resolveCli();
  if (toolchain.outcome === "failed") return toolchain;
  const folder = path.join({ segments: [request.repoRoot, scope.directory ?? ""] });
  if (!isAbsolutePath(folder)) {
    return {
      outcome: "failed",
      error: { kind: "tool-failed", detail: `Expected an absolute path: ${folder}` },
    };
  }
  const observed = request.configured({
    cli: toolchain.value,
    disableConfiguration: request.disableConfiguration,
    repoRoot: request.repoRoot,
    folder,
    config: request.config.slice(request.config.lastIndexOf("/") + 1),
    projection: scope.file.slice(scope.file.lastIndexOf("/") + 1),
    rules: rules.map(({ rule }) => rule),
    sources: read.value,
  });
  if (observed.outcome === "failed") return observed;
  if (observed.value.state === "not-included") {
    const { overriding } = observed.value;
    return {
      outcome: "ok",
      value: {
        state: "not-included",
        file: scope.file,
        hits: [],
        measured: [],
        inapplicable: [],
        nativeExceptions: [],
        overriding:
          overriding === undefined ? undefined : { config: request.config, override: overriding },
      },
    };
  }
  const suppressionsFile = createScopeFilePath(scope.directory, OXLINT_SUPPRESSIONS);
  if (suppressionsFile.outcome === "failed") return suppressionsFile;
  const location = suppressionsFile.value;
  const suppressions = readSuppressions({ ...request, location, linted: observed.value.linted });
  if (suppressions.outcome === "failed") return suppressions;
  return mapScopeObservations({
    ...request,
    sources: read.value,
    observed: observed.value,
    location,
    suppressions: suppressions.value,
  });
};

export const observeProjection = (
  request: ScopeRequest,
): Result<ScopeObservation, RunnerFailure> => {
  const { scope } = request;
  if (scope.config === undefined) return createEmptyObservation(request, "unconfigured");
  const projection = request.fileText.read({
    path: path.join({ segments: [request.repoRoot, scope.file] }),
  });
  if (projection.outcome === "failed") return createEmptyObservation(request, "missing");
  if (projection.value !== scope.generated.text)
    return createEmptyObservation(request, "out-of-date");
  if (scope.files.length === 0) return createEmptyObservation(request, "current");
  return observeIncluded({ ...request, config: scope.config });
};
