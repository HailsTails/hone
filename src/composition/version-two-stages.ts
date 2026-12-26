import type { BaseReads } from "../application/ports/base-reads.ts";
import type { NamedEnginePort } from "../application/ports/engine/engine-port.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleExtension } from "../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { RecordsContent, RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSourceOf } from "../application/ports/records/records-source-of.ts";
import type { SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import { readHoneRecords } from "../application/records/read-hone-records.ts";
import { createReadsStage } from "../application/run/base-stages.ts";
import { readCheckedTree } from "../application/run/checked-tree-of.ts";
import {
  type NamedProjectionRequest,
  projectNamedEngines,
  runNamedEngines,
} from "../application/run/engines/named-engines-run.ts";
import { readFilesNotInGit } from "../application/run/files-not-in-git.ts";
import {
  readNamedSettings,
  type NamedSettingsReading,
} from "../application/run/settings/read-settings.ts";
import { readToolCatalogue } from "../application/run/tool-catalogue.ts";
import { createTouchedSet } from "../application/run/touched-set/touched-set-of.ts";
import type {
  ProjectionStageRequest,
  VersionTwoStages,
} from "../application/run/version-two-run.ts";
import type { Check, SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import { answeredFilesOf } from "../domain/records/answering/answered-files.ts";
import type { RecordsReading } from "../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailureSource } from "../domain/report/run-load-failure.ts";
import { createRunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { CheckedTreeReading } from "../domain/repository/checked-tree.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import type { Result } from "../domain/result.ts";
import { createBoundCatalogueOf } from "../infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { createLandingDirectivesPort } from "../infrastructure/engines/landing-directives.ts";
import { createLandingReaders } from "../infrastructure/engines/protocol/landing/landing-readers.ts";
import { SETTINGS_FILE_FORMAT } from "../infrastructure/hone-config-file/settings-file.ts";
import { createCheckPieceSource } from "../infrastructure/hone-config-file/settings-sources.ts";

export type VersionTwoPorts = {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
  readonly namedEngine: NamedEnginePort;
  readonly git: GitPort;
  readonly gitCommit: GitCommitPort;
  readonly gitTree: GitTreePort;
  readonly directory: DirectoryPort;
  readonly recordsSourceOf: RecordsSourceOf;
  readonly recordsReader: RecordsReader;
  readonly settingsSourcesOf: SettingsSourcesOf;
};

export type VersionTwoLocations = {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
};

type StagesRequest = { readonly ports: VersionTwoPorts; readonly locations: VersionTwoLocations };

export type RepositoryStages = Omit<VersionTwoStages, "base">;

export type StagesOver = (request: StagesRequest) => RepositoryStages;

export type CataloguePorts = Pick<
  VersionTwoPorts,
  "fileText" | "path" | "directory" | "settingsSourcesOf"
>;

type CatalogueStagesRequest = {
  readonly ports: CataloguePorts;
  readonly locations: VersionTwoLocations;
};

const readSettingsStage = (
  request: CatalogueStagesRequest & { readonly catalogue: SymptomCatalogue },
): Result<NamedSettingsReading, RunLoadFailure> => {
  const { fileText, path } = request.ports;
  const { repoRoot, installRoot, moduleExtension } = request.locations;
  const read = readNamedSettings({
    catalogue: request.catalogue,
    sources: request.ports.settingsSourcesOf({
      fileText,
      directory: request.ports.directory,
      path,
      repoRoot,
      installRoot,
      moduleExtension,
      toolRecordKinds: request.catalogue.recordKinds,
    }),
    readPiece: createCheckPieceSource({ fileText, path, installRoot, moduleExtension }),
    settingsFormat: SETTINGS_FILE_FORMAT,
  });
  return read.outcome === "failed"
    ? {
        outcome: "failed",
        error: createRunLoadFailure({ source: read.error }),
      }
    : read;
};

const createRecordsStage = (
  request: StagesRequest & {
    readonly content: RecordsContent<Check>;
    readonly recordsAtBase: BaseReads["records"];
  },
): Result<RecordsReading, RunLoadFailure> => {
  const { fileText, directory, git, gitTree, path, recordsSourceOf, recordsReader } = request.ports;
  const source = recordsSourceOf({
    fileText,
    directory,
    git,
    gitTree,
    path,
    repoRoot: request.locations.repoRoot,
    installRoot: request.locations.installRoot,
    content: request.content,
  });
  const read = readHoneRecords({
    source,
    readAtBase: () => request.recordsAtBase({ source }),
    recordsReader,
    content: request.content,
  });
  return read.outcome === "failed"
    ? {
        outcome: "failed",
        error: createRunLoadFailure({ source: read.error }),
      }
    : read;
};

const readTreeStage = (
  request: StagesRequest & {
    readonly settings: NamedSettingsReading;
    readonly settingsFile: RepoPath;
  },
): Result<CheckedTreeReading, RunLoadFailure> => {
  const { git, fileText, path } = request.ports;
  const tree = readCheckedTree({
    git,
    fileText,
    path,
    repoRoot: request.locations.repoRoot,
    excluded: request.settings.selection.excluded,
    fixtures: request.settings.conventions.fixtures,
    eslintConfigRoots: request.settings.selection.eslintConfigRoots,
    settingsFile: request.settingsFile,
  });
  return tree.outcome === "failed"
    ? { outcome: "failed", error: createRunLoadFailure({ source: tree.error }) }
    : tree;
};

export const mapEngineStageToEnginesRequest = <Stage extends ProjectionStageRequest>(request: {
  readonly ports: Pick<VersionTwoPorts, "path" | "modules" | "namedEngine">;
  readonly locations: Pick<VersionTwoLocations, "repoRoot" | "installRoot" | "moduleExtension">;
  readonly stage: Stage;
}): Stage & NamedProjectionRequest => ({
  ...request.stage,
  repoRoot: request.locations.repoRoot,
  installRoot: request.locations.installRoot,
  moduleExtension: request.locations.moduleExtension,
  path: request.ports.path,
  modules: request.ports.modules,
  engine: request.ports.namedEngine,
  checks: request.stage.checks,
  answered: answeredFilesOf({ records: request.stage.records.records }),
});

const mapSourceOutcomeToRunOutcome = <Value>(request: {
  readonly outcome: Result<Value, RunLoadFailureSource>;
}): Result<Value, RunLoadFailure> =>
  request.outcome.outcome === "ok"
    ? request.outcome
    : {
        outcome: "failed",
        error: createRunLoadFailure({ source: request.outcome.error }),
      };

export const createCatalogueStages = (
  request: CatalogueStagesRequest,
): Pick<VersionTwoStages, "catalogue" | "settings"> => ({
  catalogue: () =>
    readToolCatalogue({
      fileText: request.ports.fileText,
      path: request.ports.path,
      installRoot: request.locations.installRoot,
      boundCatalogueOf: createBoundCatalogueOf({ directory: request.ports.directory }),
    }),
  settings: (stage) => readSettingsStage({ ...request, ...stage }),
});

export const createVersionTwoStages = (
  request: StagesRequest & { readonly settingsFile: RepoPath },
): RepositoryStages => ({
  ...createCatalogueStages(request),
  reads: createReadsStage({
    git: request.ports.git,
    directives: createLandingDirectivesPort({
      git: request.ports.git,
      readers: createLandingReaders({
        modules: request.ports.modules,
        path: request.ports.path,
        installRoot: request.locations.installRoot,
        moduleExtension: request.locations.moduleExtension,
      }),
    }),
    repoRoot: request.locations.repoRoot,
    settingsFile: request.settingsFile,
  }),
  records: (stage) => createRecordsStage({ ...request, ...stage }),
  tree: (stage) => readTreeStage({ ...request, ...stage }),
  notInGit: (stage) =>
    readFilesNotInGit({
      git: request.ports.git,
      fileText: request.ports.fileText,
      path: request.ports.path,
      repoRoot: request.locations.repoRoot,
      excluded: [...stage.settings.selection.excluded, ...stage.projectionOutputs],
      fixtures: stage.settings.conventions.fixtures,
      nestedRepositories: stage.nestedRepositories,
    }),
  engines: async (stage) =>
    mapSourceOutcomeToRunOutcome({
      outcome: await runNamedEngines(mapEngineStageToEnginesRequest({ ...request, stage })),
    }),
  projections: async (stage) =>
    mapSourceOutcomeToRunOutcome({
      outcome: await projectNamedEngines(mapEngineStageToEnginesRequest({ ...request, stage })),
    }),
  renamed: (stage) => stage.renamedSinceBase(),
  touched: (stage) =>
    createTouchedSet({
      scope: stage.scope,
      records: stage.records.records,
      changes: stage.changes,
      comparability: stage.comparability,
      renamed: stage.renamed,
    }),
});

export const createChildMeasuredStagesOver =
  (options: {
    readonly settingsFile: RepoPath;
    readonly createEngines: (
      locations: VersionTwoLocations & { readonly path: PathPort },
    ) => VersionTwoStages["engines"];
  }): StagesOver =>
  (request) => ({
    ...createVersionTwoStages({ ...request, settingsFile: options.settingsFile }),
    engines: options.createEngines({
      path: request.ports.path,
      installRoot: request.locations.installRoot,
      repoRoot: request.locations.repoRoot,
      moduleExtension: request.locations.moduleExtension,
    }),
  });
