import { failureDetailOf } from "../../../../../domain/failure-detail.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { FilesWithoutTypes } from "../../../../../domain/runner/checks-run-report.ts";
import type { ProgramStop } from "../../../../../domain/runner/program-stop.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { runInTemporaryDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createSlashedPath } from "../../../protocol/toolchain/slashed-path.ts";
import {
  type CoveringTsconfig,
  mapFilesToTsconfigs,
} from "../../../protocol/toolchain/tsconfig-coverage.ts";
import type { ReadTsconfig } from "../../../protocol/toolchain/typescript-compiler.ts";
import type { TypedOxlintRule } from "../selected-rule.ts";
import { createMeasurementConfiguration } from "./measurement-configuration.ts";
import { createBatchBudget, createOxlintBatches } from "./oxlint-batches.ts";
import { runTypedOxlintProcess, SCOPE_ARGUMENTS } from "./oxlint-command.ts";
import {
  type Diagnostic,
  mapDiagnosticSites,
  type OxlintSite,
  readOxlintDiagnostics,
} from "./oxlint-diagnostics.ts";
import { createOxlintText } from "./oxlint-text.ts";
import {
  mapWorkspaceFailureToRunnerFailure,
  OXLINT_CONFIGURATION,
  writeWorkspaceFile,
} from "./oxlint-workspace.ts";
import { listLooselyTyped, type LooselyTyped } from "./strictness-coverage.ts";

const TSCONFIG_ERROR = "typescript(tsconfig-error)";

export type TypedSource = {
  readonly file: RepoPath;
  readonly fileName: string;
  readonly source: string;
};

export type TypedSite = Omit<OxlintSite, "index"> & { readonly file: RepoPath };

export type TypedObservation = {
  readonly sites: readonly TypedSite[];
  readonly unread: readonly RepoPath[];
  readonly withoutTypes: readonly FilesWithoutTypes[];
  readonly looselyTyped: readonly LooselyTyped[];
};

type TypedRequest = {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly repoRoot: AbsolutePath;
  readonly rules: readonly TypedOxlintRule[];
  readonly sources: readonly TypedSource[];
};

export type RunTypedOxlint = (request: TypedRequest) => Result<TypedObservation, RunnerFailure>;

type BatchRequest = Pick<TypedRequest, "cli" | "folder" | "repoRoot" | "sources"> & {
  readonly prefix: readonly string[];
  readonly ruleIds: readonly string[];
  readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig>;
};

export const NOTHING_TYPED: Result<TypedObservation, RunnerFailure> = {
  outcome: "ok",
  value: { sites: [], unread: [], withoutTypes: [], looselyTyped: [] },
};

const createProgramFailure = (request: {
  readonly stop: ProgramStop;
  readonly sources: readonly TypedSource[];
}): Result<TypedObservation, RunnerFailure> => {
  const { stop, sources } = request;
  return {
    outcome: "ok",
    value: {
      sites: [],
      unread: sources.map(({ file }) => file),
      withoutTypes: [{ reason: "program-failed", stop, files: sources.length }],
      looselyTyped: [],
    },
  };
};

const findRefusedTsconfig = (request: {
  readonly batch: BatchRequest;
  readonly filename: string;
}): RepoPath | undefined => {
  const { folder, repoRoot, tsconfigs } = request.batch;
  const named = [
    createSlashedPath([request.filename]),
    createSlashedPath([folder, request.filename]),
  ];
  return [...tsconfigs.values()].find(({ file }) =>
    named.includes(createSlashedPath([repoRoot, file])),
  )?.file;
};

const createRefusedObservation = (request: {
  readonly batch: BatchRequest;
  readonly diagnostic: Diagnostic;
}): Result<TypedObservation, RunnerFailure> => {
  const { batch, diagnostic } = request;
  const { filename, message, help } = diagnostic;
  const refusal = createOxlintText({ text: help ?? message });
  const tsconfig = findRefusedTsconfig({ batch, filename });
  if (tsconfig === undefined)
    return createProgramFailure({
      stop: { kind: "refused-elsewhere", file: filename, refusal },
      sources: batch.sources,
    });
  const unread = batch.sources
    .map(({ file }) => file)
    .filter((file) => batch.tsconfigs.get(file)?.file === tsconfig);
  return {
    outcome: "ok",
    value: {
      sites: [],
      unread,
      withoutTypes: [{ reason: "tsconfig-invalid", tsconfig, refusal, files: unread.length }],
      looselyTyped: [],
    },
  };
};

const joinObservations = (
  outcomes: readonly Result<TypedObservation, RunnerFailure>[],
): Result<TypedObservation, RunnerFailure> => {
  const joined = gatheredOutcomes({
    outcomes: outcomes.map((outcome) => listedOutcome({ outcome })),
  });
  return joined.outcome === "failed"
    ? joined
    : {
        outcome: "ok",
        value: {
          sites: joined.value.flatMap(({ sites }) => sites),
          unread: joined.value.flatMap(({ unread }) => unread),
          withoutTypes: joined.value.flatMap(({ withoutTypes }) => withoutTypes),
          looselyTyped: joined.value.flatMap(({ looselyTyped }) => looselyTyped),
        },
      };
};

const BYTE_ORDER_MARK = /^\uFEFF/u;

const createMarkFreeSource = (source: TypedSource): TypedSource => ({
  ...source,
  source: source.source.replace(BYTE_ORDER_MARK, ""),
});

const createFoundObservation = (request: {
  readonly batch: BatchRequest;
  readonly found: readonly Diagnostic[];
}): Result<TypedObservation, RunnerFailure> => {
  const { sources, ruleIds } = request.batch;
  const sites = mapDiagnosticSites({
    diagnostics: request.found,
    files: sources.map(({ fileName }) => fileName),
    sources: sources.map(createMarkFreeSource),
    mapSite: ({ index, ...site }, { file }): TypedSite => ({ ...site, file }),
    rules: ruleIds,
  });
  return sites.outcome === "failed"
    ? sites
    : {
        outcome: "ok",
        value: {
          sites: sites.value,
          unread: [],
          withoutTypes: [],
          looselyTyped: [],
        },
      };
};

const runTypedBatch = (batch: BatchRequest): Result<TypedObservation, RunnerFailure> => {
  const { sources, ruleIds } = batch;
  const ran = runTypedOxlintProcess({
    cli: batch.cli,
    folder: batch.folder,
    arguments: [...batch.prefix, ...sources.map(({ fileName }) => fileName)],
  });
  if (ran.outcome === "failed") return createProgramFailure({ stop: ran.error, sources });
  const read = readOxlintDiagnostics({ purpose: "raw-measurement", text: ran.value });
  if (read.outcome === "failed") return read;
  const { diagnostics, number_of_files, number_of_rules } = read.value;
  if (number_of_files !== sources.length || number_of_rules !== ruleIds.length)
    return createToolFailure({ fault: { kind: "oxlint-typed-rules-unmeasured" } });
  const refusals = new Map(
    diagnostics
      .filter(({ code }) => code === TSCONFIG_ERROR)
      .toReversed()
      .map((refusal) => [refusal.filename, refusal]),
  );
  return joinObservations([
    createFoundObservation({
      batch,
      found: diagnostics.filter(({ code }) => code !== TSCONFIG_ERROR),
    }),
    ...[...refusals.values()].map((diagnostic) => createRefusedObservation({ batch, diagnostic })),
  ]);
};

const runTypedBatches = (
  request: TypedRequest & {
    readonly config: string;
    readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig>;
  },
): Result<TypedObservation, RunnerFailure> => {
  const prefix = [
    "--config",
    request.config,
    ...SCOPE_ARGUMENTS,
    "--no-ignore",
    "--type-aware",
    "--format=json",
    "--",
  ];
  const batches = createOxlintBatches({
    sources: request.sources,
    budget: createBatchBudget({ cli: request.cli, prefixes: [prefix] }),
  });
  const ruleIds = [...new Set(request.rules.map(({ id }) => id))];
  return joinObservations(
    batches.map(({ sources }) => runTypedBatch({ ...request, prefix, ruleIds, sources })),
  );
};

const runInTemporaryFolder = (
  request: TypedRequest & { readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig> },
): Result<TypedObservation, RunnerFailure> => {
  const ran = runInTemporaryDirectory({
    outside: request.repoRoot,
    use: (folder): Result<TypedObservation, RunnerFailure> => {
      const written = writeWorkspaceFile({
        folder,
        file: OXLINT_CONFIGURATION,
        contents: JSON.stringify(createMeasurementConfiguration(request.rules)),
      });
      return written.outcome === "failed"
        ? written
        : runTypedBatches({ ...request, config: written.value });
    },
  });
  return ran.outcome === "failed"
    ? mapWorkspaceFailureToRunnerFailure({ failure: ran.error })
    : ran;
};

const createUncoveredObservation = (files: readonly RepoPath[]): TypedObservation => ({
  sites: [],
  unread: files,
  withoutTypes: files.map((file) => ({ reason: "no-tsconfig", file })),
  looselyTyped: [],
});

const listSourcesByTsconfig = (request: {
  readonly sources: readonly TypedSource[];
  readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig>;
}): readonly TypedSource[] =>
  [
    ...Map.groupBy(request.sources, ({ file }) => request.tsconfigs.get(file)?.file).values(),
  ].flat();

const createStrictObservation = (request: {
  readonly observation: TypedObservation;
  readonly rules: readonly string[];
  readonly tsconfigs: ReadonlyMap<RepoPath, CoveringTsconfig>;
}): TypedObservation => {
  const { observation, rules, tsconfigs } = request;
  const unread = new Set(observation.unread);
  const looselyTyped = listLooselyTyped({
    rules,
    tsconfigs: new Map([...tsconfigs].filter(([file]) => !unread.has(file))),
  });
  return {
    ...observation,
    looselyTyped,
    sites: observation.sites.filter(
      ({ rule, file }) =>
        !looselyTyped.some((loose) => loose.rule === rule && loose.files.includes(file)),
    ),
  };
};

export type Tsconfigs = ReadonlyMap<RepoPath, CoveringTsconfig>;

export const readTsconfigs = (request: {
  readonly repoRoot: AbsolutePath;
  readonly files: readonly RepoPath[];
  readonly readTsconfig: ReadTsconfig;
}): Result<Tsconfigs, RunnerFailure> => {
  const { repoRoot, readTsconfig, files } = request;
  try {
    return { outcome: "ok", value: mapFilesToTsconfigs({ repoRoot, readTsconfig, files }) };
  } catch (thrown) {
    return createToolFailure({
      fault: { kind: "oxlint-tsconfigs-unread", detail: failureDetailOf({ thrown }) },
    });
  }
};

const runCoveredSources = (
  request: TypedRequest & { readonly tsconfigs: Tsconfigs },
): Result<TypedObservation, RunnerFailure> => {
  const { tsconfigs } = request;
  const { covered = [], uncovered = [] } = Object.groupBy(request.sources, ({ file }) =>
    tsconfigs.has(file) ? "covered" : "uncovered",
  );
  return joinObservations([
    { outcome: "ok", value: createUncoveredObservation(uncovered.map(({ file }) => file)) },
    covered.length === 0
      ? NOTHING_TYPED
      : runInTemporaryFolder({
          ...request,
          sources: listSourcesByTsconfig({ sources: covered, tsconfigs }),
        }),
  ]);
};

export const createRunTypedOxlint =
  (ports: { readonly readTsconfig: ReadTsconfig }): RunTypedOxlint =>
  (request) => {
    if (request.rules.length === 0 || request.sources.length === 0) return NOTHING_TYPED;
    const read = readTsconfigs({
      repoRoot: request.repoRoot,
      files: request.sources.map(({ file }) => file),
      ...ports,
    });
    if (read.outcome === "failed") return read;
    const tsconfigs = read.value;
    const observed = runCoveredSources({ ...request, tsconfigs });
    if (observed.outcome === "failed") return observed;
    const rules = [...new Set(request.rules.map(({ id }) => id))];
    const observation = createStrictObservation({ observation: observed.value, rules, tsconfigs });
    return { outcome: "ok", value: observation };
  };
