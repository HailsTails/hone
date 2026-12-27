import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type { CheckReport } from "../../../domain/report/upgrade/check-report.ts";
import type {
  SelectedTreeFailure,
  VersionOneProjectionFailure,
} from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { CheckedTree } from "../../../domain/repository/checked-tree.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  createClauseIndex,
  readClauseEntry,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { RunnerFailures } from "../../../domain/runner/runner-failure.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import { DEFAULT_CONVENTIONS } from "../../../domain/settings/conventions.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { SelectionReading } from "../../../domain/settings/upgrade/selection/selection.ts";
import { VERSION_ONE_SETTINGS_FILE_NAME } from "../../../domain/settings/upgrade/version-one-file-names.ts";
import type { EnginePass, EnginePassFailure } from "../../ports/upgrade/engine-pass.ts";
import type { VersionOneProofFailure } from "../../ports/upgrade/proof-runs.ts";
import type { CheckedVersionOneProjection } from "../../ports/upgrade/version-one-measurement.ts";
import type { ProjectionRequest } from "../../ports/upgrade/version-one-projection-port.ts";
import type {
  ClauseRuleId,
  VersionOneProjectionPort,
  VersionTwoImports,
} from "../../ports/upgrade/version-one-projection-port.ts";
import { readCheckedTree } from "../../run/checked-tree-of.ts";
import { createFoundTreeCheckReach } from "../found-tree/found-tree-reach.ts";
import {
  createExceptionBaseline,
  partialAssessmentsOf,
  createUpgradeTouchedSet,
  unmeasuredOf,
} from "./measurement.ts";
import {
  createNamedVersionOneEnginePass,
  type NamedVersionOnePassRequest,
} from "./named-version-one-engine-pass.ts";
import type { VersionOneCheckInput } from "./version-one-check-input.ts";
import { createVersionOneNames } from "./version-one-observations.ts";
import { createVersionOneProofReport } from "./version-one-proof-report.ts";

type BeforeInput = Pick<
  NamedVersionOnePassRequest,
  | "sources"
  | "readPiece"
  | "ruleContent"
  | "selection"
  | "versionOne"
  | "measureVersionOne"
  | "engine"
> & {
  readonly check: VersionOneCheckInput;
  readonly projection: VersionOneProjectionPort;
  readonly projectionFile: RepoPath;
  readonly versionOneSettingsFile: RepoPath;
};

type Ready = { readonly selected: SelectionReading; readonly tree: CheckedTree };

const ESLINT = "eslint";

const readSelectionAndTree = (request: {
  readonly check: VersionOneCheckInput;
  readonly versionOneSettingsFile: RepoPath;
}): Result<Ready, SelectedTreeFailure> => {
  const { check } = request;
  const read = check.selectionRepository.read();
  if (read.outcome === "failed") return read;
  const tree = readCheckedTree({
    ...check,
    excluded: read.value.excluded,
    conventions: DEFAULT_CONVENTIONS,
    eslintConfigRoots: read.value.eslintConfigRoots,
    settingsFile: request.versionOneSettingsFile,
  });
  return tree.outcome === "failed"
    ? tree
    : { outcome: "ok", value: { selected: read.value, tree: tree.value.tree } };
};

const projectRequestOf = (request: {
  readonly ready: Ready;
  readonly check: VersionOneCheckInput;
  readonly records: readonly ExceptionRecord[];
}): ProjectionRequest => {
  const { ready, check } = request;
  return {
    repoRoot: check.repoRoot,
    installRoot: check.installRoot,
    declaredConfigRoots: ready.tree.declaredConfigRoots,
    trackedPaths: ready.tree.tracked,
    clauses: ready.selected.bindings
      .filter(({ mechanism }) => mechanism === ESLINT)
      .map(({ clause }) => clause),
    records: request.records.filter(({ mechanism }) => mechanism === ESLINT),
  };
};

export const mapClauseRuleIdsToCheckRules = (request: {
  readonly checks: readonly (readonly [CheckAddressText, ClauseAddress])[];
  readonly clauseRuleIds: readonly ClauseRuleId[];
}): Result<readonly (readonly [CheckAddressText, string])[], EnginePassFailure> => {
  const clauseRuleIds = createClauseIndex({
    entries: request.clauseRuleIds.map(({ clause, ruleId }) => [clause, ruleId]),
  });
  return everyOk({
    entries: request.checks,
    resolve: ([check, clause]): Result<readonly [CheckAddressText, string], EnginePassFailure> => {
      const id = readClauseEntry({ index: clauseRuleIds, clause });
      return id === undefined
        ? { outcome: "failed", error: { kind: "check-without-projected-rule", check } }
        : { outcome: "ok", value: [check, id] };
    },
  });
};

const createCheckedProjection = async (
  request: BeforeInput & { readonly ready: Ready; readonly records: readonly ExceptionRecord[] },
): Promise<Result<CheckedVersionOneProjection | undefined, EnginePassFailure>> => {
  const projection = projectRequestOf(request);
  if (projection.clauses.length === 0) return { outcome: "ok", value: undefined };
  const inspected = await request.projection.inspect(projection);
  if (inspected.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "version-one-unloaded",
        failure: { kind: "runner-failed", mechanism: ESLINT, failures: inspected.error },
      },
    };
  }
  const names = createVersionOneNames({
    selected: request.ready.selected.selection.selected,
    versionOne: request.versionOne,
  });
  if (names.outcome === "failed") return names;
  const rules = mapClauseRuleIdsToCheckRules({
    checks: [...(names.value.get(ESLINT) ?? [])],
    clauseRuleIds: inspected.value.clauseRuleIds,
  });
  if (rules.outcome === "failed") return rules;
  return {
    outcome: "ok",
    value: {
      settingsFile: VERSION_ONE_SETTINGS_FILE_NAME,
      projectionFile: request.projectionFile,
      packageFiles: inspected.value.files.filter((file) => file !== request.projectionFile),
      rules: new Map(rules.value),
    },
  };
};

const createNamedPass = (request: BeforeInput & { readonly ready: Ready }): EnginePass =>
  createNamedVersionOneEnginePass({
    ...request.check,
    measureVersionOne: request.measureVersionOne,
    engine: request.engine,
    selected: request.ready.selected.selection.selected,
    selection: request.selection,
    versionOne: request.versionOne,
    tree: request.ready.tree,
    sources: request.sources,
    readPiece: request.readPiece,
    ruleContent: request.ruleContent,
    settingsPath: SETTINGS_FILE_NAME,
    checkProjection: ({ records }) => createCheckedProjection({ ...request, records }),
  });

type ProjectionImports = {
  readonly records: readonly ExceptionRecord[];
  readonly file: RepoPath;
  readonly text: string;
};

export type UpgradeBefore = {
  readonly enginePass: EnginePass;
  readonly report: () => Promise<Result<CheckReport, VersionOneProofFailure>>;
  readonly prepareProjections: (
    records: readonly ExceptionRecord[],
  ) => Promise<Result<readonly ProjectionWrite[], VersionOneProjectionFailure>>;
  readonly mapProjectionImports: (
    request: ProjectionImports,
  ) => Promise<Result<VersionTwoImports, VersionOneProjectionFailure>>;
};

type ReadBefore = {
  readonly request: BeforeInput;
  readonly readReady: () => Result<Ready, SelectedTreeFailure>;
};

const mapRunnerFailuresToLoadFailure = <Value>(request: {
  readonly projected: Result<Value, RunnerFailures>;
}): Result<Value, VersionOneProjectionFailure> => {
  const { projected } = request;
  if (projected.outcome === "ok") return projected;
  return {
    outcome: "failed",
    error: { kind: "runner-failed", mechanism: ESLINT, failures: projected.error },
  };
};

const createBeforeEnginePass = ({ request, readReady }: ReadBefore): EnginePass => ({
  findingsFor: (given) => {
    const ready = readReady();
    return ready.outcome === "failed"
      ? Promise.resolve({
          outcome: "failed",
          error: { kind: "version-one-unloaded", failure: ready.error },
        })
      : createNamedPass({ ...request, ready: ready.value }).findingsFor(given);
  },
});

const createProofReport = async ({
  request,
  readReady,
}: ReadBefore): Promise<Result<CheckReport, VersionOneProofFailure>> => {
  const ready = readReady();
  if (ready.outcome === "failed") {
    return { outcome: "failed", error: { kind: "load-failed", failure: ready.error } };
  }
  const pass = createNamedPass({ ...request, ready: ready.value });
  const { check } = request;
  const reach = createFoundTreeCheckReach(request);
  const entries = reach.exceptions.read();
  if (entries.outcome === "failed") {
    return { outcome: "failed", error: { kind: "load-failed", failure: entries.error } };
  }
  const selection = ready.value.selected;
  const exceptionBaseline = createExceptionBaseline({
    reach: { ...reach, repoRoot: check.repoRoot },
    exceptionEntryParser: check.exceptionEntryParser,
    entries: entries.value.map(({ entry }) => entry),
  });
  const exceptions = check.exceptionEntryParser.parseExceptionEntries({
    entries: entries.value,
    selection: selection.selection,
    baseline: exceptionBaseline,
    fileExceptionWhyChains: selection.fileExceptionWhyChains,
  });
  const records = exceptions.records;
  const touched = createUpgradeTouchedSet({ assessment: check.assessment });
  return createVersionOneProofReport({
    selection,
    exceptions,
    touched,
    pass,
    assessment: partialAssessmentsOf({ assessment: check.assessment, records }),
    unmeasured: unmeasuredOf({ touched, records, exceptionBaseline }),
  });
};

const createProjectionWrites = async (
  before: ReadBefore & { readonly records: readonly ExceptionRecord[] },
): Promise<Result<readonly ProjectionWrite[], VersionOneProjectionFailure>> => {
  const ready = before.readReady();
  if (ready.outcome === "failed") return ready;
  const projection = projectRequestOf({
    ...before.request,
    ready: ready.value,
    records: before.records,
  });
  if (projection.clauses.length === 0) return { outcome: "ok", value: [] };
  const prepared = await before.request.projection.prepare(projection);
  return mapRunnerFailuresToLoadFailure({ projected: prepared });
};

const mapProjectionImportsToVersionTwo = async (
  before: ReadBefore & ProjectionImports,
): Promise<Result<VersionTwoImports, VersionOneProjectionFailure>> => {
  const ready = before.readReady();
  if (ready.outcome === "failed") return ready;
  const mapped = await before.request.projection.mapImportsToVersionTwo({
    projection: projectRequestOf({
      ...before.request,
      ready: ready.value,
      records: before.records,
    }),
    file: before.file,
    text: before.text,
  });
  return mapRunnerFailuresToLoadFailure({ projected: mapped });
};

export const createUpgradeBefore = (request: BeforeInput): UpgradeBefore => {
  let readiness: Result<Ready, SelectedTreeFailure> | undefined;
  const before: ReadBefore = {
    request,
    readReady: () => (readiness ??= readSelectionAndTree(request)),
  };
  return {
    enginePass: createBeforeEnginePass(before),
    report: () => createProofReport(before),
    prepareProjections: (records) => createProjectionWrites({ ...before, records }),
    mapProjectionImports: (given) => mapProjectionImportsToVersionTwo({ ...before, ...given }),
  };
};
