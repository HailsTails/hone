import type { NamedEngineRunRequest } from "../../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsolutePath } from "../../../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { listReportedSpecifics } from "../../../../../domain/runner/check-binding.ts";
import type {
  CheckHit,
  CheckMeasurement,
  CheckNativeException,
} from "../../../../../domain/runner/check-observations.ts";
import type { FilesWithoutTypes } from "../../../../../domain/runner/checks-run-report.ts";
import type { NotIncludedCause } from "../../../../../domain/runner/projection-cause.ts";
import { mapCommittedToCurrency } from "../../../../../domain/runner/projection-currency.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { mapSourceToLines } from "../../../../../domain/source-lines.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import { createSpanSpecifics } from "../../../protocol/reported-span/span-specifics.ts";
import { listKeptReports } from "../report-filter.ts";
import { listTypedRules, mapToShortRuleId } from "../selected-rule.ts";
import type {
  ConfiguredOxlintResult,
  OxlintOverride,
  runConfiguredOxlint,
} from "../toolchain/configured-oxlint.ts";
import type { RunTypedOxlint, TypedObservation } from "../toolchain/typed-oxlint.ts";
import {
  OXLINT_SUPPRESSIONS,
  readSuppressions,
  type SuppressionCounts,
} from "./bulk-suppressions.ts";
import { runOxlintByFolder } from "./folder-measurement.ts";
import { mapDisabledChecks } from "./inline.ts";
import type { ProjectionRule } from "./oxlint-projection.ts";
import type { PlannedProjection } from "./project.ts";
import { createScopeFileName, createScopeFilePath } from "./scopes.ts";
import { createTypeReach, type MapPairToTypeReach } from "./type-reach.ts";

const path = createDefaultPathPort({});

type ScopeState = "current" | "missing" | "out-of-date" | "not-included" | "unconfigured";

type ObservedScope = {
  readonly file: RepoPath;
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly withoutTypes: readonly FilesWithoutTypes[];
};

type EmptyState = Exclude<ScopeState, "not-included">;

export type ScopeObservation =
  | (ObservedScope & { readonly state: EmptyState })
  | (ObservedScope & {
      readonly state: "not-included";
      readonly cause: NotIncludedCause;
    });

type ScopeRequest = Pick<NamedEngineRunRequest, "repoRoot" | "testFiles" | "generated"> & {
  readonly scope: PlannedProjection;
  readonly rules: readonly ProjectionRule[];
  readonly fileText: Pick<FileTextPort, "read" | "exists">;
  readonly resolveCli: () => Result<string, RunnerFailure>;
  readonly disableConfiguration: string;
  readonly configured: typeof runConfiguredOxlint;
  readonly runTyped: RunTypedOxlint;
};

const NOTHING_OBSERVED = {
  hits: [],
  measured: [],
  inapplicable: [],
  nativeExceptions: [],
  withoutTypes: [],
} satisfies Omit<ObservedScope, "file">;

const createEmptyObservation = (
  request: ScopeRequest,
  state: EmptyState,
): Result<ScopeObservation, RunnerFailure> => ({
  outcome: "ok",
  value: { ...NOTHING_OBSERVED, state, file: request.scope.file },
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
        error: { kind: "file-unreadable", file: request.file, detail: read.error.detail },
      }
    : {
        outcome: "ok",
        value: {
          file: request.file,
          fileName: createScopeFileName({
            directory: request.scope.directory,
            file: request.file,
          }),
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

type SourceObservations = Pick<ObservedScope, "measured" | "inapplicable" | "nativeExceptions">;

const createSourceObservations = (request: {
  readonly sources: readonly ScopeSource[];
  readonly linted: ReadonlySet<string>;
  readonly unread: ReadonlySet<RepoPath>;
  readonly looselyTyped: TypedObservation["looselyTyped"];
  readonly suppressions: SuppressionCounts;
  readonly location: RepoPath;
  readonly reachedRules: (file: RepoPath) => readonly ProjectionRule[];
  readonly mapPairToTypeReach: MapPairToTypeReach;
}): SourceObservations => {
  const measured: CheckMeasurement[] = [];
  const inapplicable: CheckMeasurement[] = [];
  const nativeExceptions: CheckNativeException[] = [];
  request.sources.forEach(({ file, fileName }) => {
    const included = request.linted.has(fileName);
    const counts = request.suppressions[fileName];
    request.reachedRules(file).forEach((entry) => {
      const check = entry.binding.address;
      const suppressionKey = mapToShortRuleId(entry.rule.id);
      const typeReach = request.mapPairToTypeReach({ entry, file });
      if (!included) nativeExceptions.push({ kind: "ignore", file, check });
      else if ((counts?.[suppressionKey]?.count ?? 0) > 0) {
        nativeExceptions.push({
          kind: "suppression-entry",
          file,
          check,
          location: request.location,
        });
      } else if (typeReach === "generated") inapplicable.push({ file, check });
      else if (
        typeReach === "reads-no-types" ||
        !(
          request.unread.has(file) ||
          request.looselyTyped.some(
            ({ rule, files }) => rule === entry.rule.id && files.includes(file),
          )
        )
      )
        measured.push({ file, check });
    });
  });
  return { measured, inapplicable, nativeExceptions };
};

const createHits = (request: {
  readonly sources: readonly ScopeSource[];
  readonly rules: readonly ProjectionRule[];
  readonly sites: readonly TypedObservation["sites"][number][];
  readonly reachedRules: (file: RepoPath) => readonly ProjectionRule[];
}): ObservedScope["hits"] => {
  const sourceTexts = new Map(request.sources.map(({ file, source }) => [file, source]));
  const keptSites = new Map(
    request.rules.map((entry) => [
      entry,
      new Set(
        listKeptReports({
          leavesOut: entry.rule.leavesOut,
          reports: request.sites.filter(({ rule }) => rule === entry.rule.id),
        }),
      ),
    ]),
  );
  return request.sites.flatMap((site) => {
    const { file, line, column, spanText } = site;
    const source = sourceTexts.get(file) ?? "";
    const snippet = mapSourceToLines(source)[line - 1]?.trim() ?? "";
    return request
      .reachedRules(file)
      .filter((entry) => keptSites.get(entry)?.has(site) === true)
      .map(({ binding }) => ({
        check: binding.address,
        file,
        anchor: { line, column },
        snippet,
        ...createSpanSpecifics({ reported: listReportedSpecifics({ binding }), spanText }),
      }));
  });
};

const mapLooselyTypedToChecks = (request: {
  readonly loose: TypedObservation["looselyTyped"][number];
  readonly rules: readonly ProjectionRule[];
  readonly reachedRules: (file: RepoPath) => readonly ProjectionRule[];
  readonly mapPairToTypeReach: MapPairToTypeReach;
}): readonly FilesWithoutTypes[] => {
  const { rule, tsconfig, options, files } = request.loose;
  return request.rules
    .filter((entry) => entry.rule.id === rule)
    .flatMap((entry): readonly FilesWithoutTypes[] => {
      const missed = files.filter(
        (file) =>
          request.reachedRules(file).includes(entry) &&
          request.mapPairToTypeReach({ entry, file }) === "reads-types",
      );
      return missed.length === 0
        ? []
        : [
            {
              reason: "options-off",
              check: entry.binding.address,
              tsconfig,
              options,
              files: missed.length,
            },
          ];
    });
};

const mapReportedDisables = (
  sources: readonly ScopeSource[],
  observed: Extract<ConfiguredOxlintResult, { readonly state: "included" }>,
) => {
  const byFileName = new Map(sources.map((source) => [source.fileName, source.file]));
  const disables: { file: RepoPath; line: number; text: string }[] = [];
  const unrequested: string[] = [];
  observed.disables.forEach(({ fileName, line, text }) => {
    const file = byFileName.get(fileName);
    if (file === undefined) unrequested.push(fileName);
    else disables.push({ file, line, text });
  });
  return { disables, unrequested };
};

const mapScopeObservations = (
  request: ScopeRequest & {
    readonly sources: readonly ScopeSource[];
    readonly observed: Extract<ConfiguredOxlintResult, { readonly state: "included" }>;
    readonly typed: TypedObservation;
    readonly reachedRules: (file: RepoPath) => readonly ProjectionRule[];
    readonly mapPairToTypeReach: MapPairToTypeReach;
    readonly location: RepoPath;
    readonly suppressions: SuppressionCounts;
  },
): Result<ScopeObservation, RunnerFailure> => {
  const { scope, rules, sources, observed, typed, reachedRules } = request;
  const { disables, unrequested } = mapReportedDisables(sources, observed);
  if (unrequested.length > 0) {
    return createToolFailure({
      fault: { kind: "oxlint-disable-unrequested", files: unrequested },
    });
  }
  const { measured, inapplicable, nativeExceptions } = createSourceObservations({
    ...request,
    linted: new Set(observed.linted),
    unread: new Set(typed.unread),
    looselyTyped: typed.looselyTyped,
  });
  const reported = observed.sites.flatMap((site) => {
    const source = sources[site.index];
    return source === undefined ? [] : [{ ...site, file: source.file }];
  });
  if (reported.length !== observed.sites.length)
    return createToolFailure({ fault: { kind: "oxlint-finding-unrequested" } });
  const sites = [...reported, ...typed.sites];
  return {
    outcome: "ok",
    value: {
      state: "current",
      file: scope.file,
      hits: createHits({ sources, rules, sites, reachedRules }),
      measured,
      inapplicable: [
        ...inapplicable,
        ...createOutsidePairs({ rules, files: scope.files, reachedRules }),
      ],
      withoutTypes: [
        ...typed.withoutTypes,
        ...typed.looselyTyped.flatMap((loose) => mapLooselyTypedToChecks({ ...request, loose })),
      ],
      nativeExceptions: [
        ...disables.flatMap(({ file, line, text }) =>
          mapDisabledChecks({ file, line, text, rules: reachedRules(file) }),
        ),
        ...nativeExceptions,
      ],
    },
  };
};

const mapOverrideToCause = (request: {
  readonly config: RepoPath;
  readonly override: OxlintOverride | undefined;
}): NotIncludedCause =>
  request.override === undefined
    ? { kind: "oxlint-projection-not-extended" }
    : {
        kind: "oxlint-override-after-projection",
        config: request.config,
        rules: request.override.rules,
        files: request.override.files,
      };

const createNotIncludedObservation = (request: {
  readonly file: RepoPath;
  readonly config: RepoPath;
  readonly override: OxlintOverride | undefined;
}): Result<ScopeObservation, RunnerFailure> => {
  const { file, config, override } = request;
  return {
    outcome: "ok",
    value: {
      ...NOTHING_OBSERVED,
      state: "not-included",
      file,
      cause: mapOverrideToCause({ config, override }),
    },
  };
};

type ScopeInput = {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly sources: readonly ScopeSource[];
};

const readScopeInput = (request: ScopeRequest): Result<ScopeInput, RunnerFailure> => {
  const { scope } = request;
  const read = gatheredOutcomes({
    outcomes: scope.files.map((file) =>
      listedOutcome({ outcome: readSource({ ...request, file }) }),
    ),
  });
  if (read.outcome === "failed") return read;
  const toolchain = request.resolveCli();
  if (toolchain.outcome === "failed") return toolchain;
  const { repoRoot } = request;
  const folder =
    scope.directory === undefined
      ? repoRoot
      : createAbsolutePath({ root: repoRoot, file: scope.directory });
  return { outcome: "ok", value: { cli: toolchain.value, folder, sources: read.value } };
};

type IncludedScope = {
  readonly input: ScopeInput;
  readonly observed: Extract<ConfiguredOxlintResult, { readonly state: "included" }>;
};

const observeTypes = (
  request: ScopeRequest &
    IncludedScope & {
      readonly reachedRules: (file: RepoPath) => readonly ProjectionRule[];
      readonly mapPairToTypeReach: MapPairToTypeReach;
    },
): Result<TypedObservation, RunnerFailure> => {
  const { input, reachedRules, mapPairToTypeReach } = request;
  const linted = new Set(request.observed.linted);
  return request.runTyped({
    ...input,
    repoRoot: request.repoRoot,
    rules: listTypedRules(request.rules.map(({ rule }) => rule)),
    sources: input.sources.filter(
      ({ file, fileName }) =>
        linted.has(fileName) &&
        reachedRules(file).some((entry) => mapPairToTypeReach({ entry, file }) === "reads-types"),
    ),
  });
};

const observeFindings = (
  request: ScopeRequest & IncludedScope,
): Result<ScopeObservation, RunnerFailure> => {
  const { rules, scope, input, observed, testFiles, generated } = request;
  const reachedRules = (file: RepoPath): readonly ProjectionRule[] =>
    mapFileToReachedRules({ rules, file, testFiles });
  const mapPairToTypeReach = createTypeReach({ rules, generated });
  const typed = observeTypes({ ...request, reachedRules, mapPairToTypeReach });
  if (typed.outcome === "failed") return typed;
  const suppressionsFile = createScopeFilePath(scope.directory, OXLINT_SUPPRESSIONS);
  if (suppressionsFile.outcome === "failed") return suppressionsFile;
  const location = suppressionsFile.value;
  const suppressions = readSuppressions({ ...request, location, linted: observed.linted });
  if (suppressions.outcome === "failed") return suppressions;
  return mapScopeObservations({
    ...request,
    sources: input.sources,
    typed: typed.value,
    reachedRules,
    mapPairToTypeReach,
    location,
    suppressions: suppressions.value,
  });
};

const observeIncluded = (
  request: ScopeRequest & { readonly config: RepoPath },
): Result<ScopeObservation, RunnerFailure> => {
  const { scope, rules, config } = request;
  const input = readScopeInput(request);
  if (input.outcome === "failed") return input;
  const measured = runOxlintByFolder({
    ...input.value,
    configured: request.configured,
    disableConfiguration: request.disableConfiguration,
    repoRoot: request.repoRoot,
    config: config.slice(config.lastIndexOf("/") + 1),
    projection: scope.file.slice(scope.file.lastIndexOf("/") + 1),
    rules: rules.map(({ rule }) => rule),
  });
  if (measured.outcome === "failed") return measured;
  const { sources, observed } = measured.value;
  if (observed.state === "not-included") {
    const { overriding } = observed;
    return createNotIncludedObservation({ file: scope.file, config, override: overriding });
  }
  return observeFindings({ ...request, input: { ...input.value, sources }, observed });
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
  const currency = mapCommittedToCurrency({
    projected: scope.generated,
    committed: projection.value,
  });
  if (currency === "out-of-date") return createEmptyObservation(request, currency);
  if (scope.files.length === 0) return createEmptyObservation(request, "current");
  return observeIncluded({ ...request, config: scope.config });
};
