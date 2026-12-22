import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { shownPathOfRepository } from "../infrastructure/command-line/installation/shown-path.ts";
import { createBoundCatalogueOf } from "../infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { createExceptionBaseReader } from "../infrastructure/discipline-exceptions-folder/exception-base-reader.ts";
import { createExceptionRepositories } from "../infrastructure/discipline-exceptions-folder/exception-layout.ts";
import { exceptionEntryParser } from "../infrastructure/discipline-exceptions-folder/exception-records.ts";
import { createChildEnginesStage } from "../infrastructure/engines/protocol/child-measurement/child-measurement.ts";
import type { MeasurementSessions } from "../infrastructure/engines/protocol/child-measurement/measurement-sessions.ts";
import { createSessionClosingWrites } from "../infrastructure/engines/protocol/child-measurement/session-closing-writes.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { SETTINGS_FILE_FORMAT } from "../infrastructure/hone-config-file/settings-file.ts";
import {
  createCheckPieceSource,
  createSettingsSources,
} from "../infrastructure/hone-config-file/settings-sources.ts";
import { createRecordsFolder } from "../infrastructure/hone-records-folder/folder-layout/records-folder.ts";
import { createRecordsReader } from "../infrastructure/hone-records-folder/reading/records-reading.ts";
import { recordsEditor } from "../infrastructure/hone-records-folder/writing/records-edit.ts";
import type { ExecutionPort } from "../infrastructure/node/process/execution-port.ts";
import { mapLoadFailureToDetail } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";
import { createVersionOneAwareRecordsSource } from "../infrastructure/upgrade/version-one-base/base-standing-records-source.ts";
import { createFoundTreeRecordsSourceFactory } from "../infrastructure/upgrade/version-one-base/found-tree-records-source.ts";
import { runnerEnginesOver } from "./runner-engines.ts";
import { createDiskSelectionRepository } from "./selection-repository.ts";
import type { ToolPaths, ToolPorts } from "./tool-ports.ts";
import { createChildMeasuredStagesOver, createVersionTwoStages } from "./version-two-stages.ts";

export type NodePorts = Pick<
  ToolPorts,
  | "path"
  | "fileText"
  | "modules"
  | "git"
  | "gitTree"
  | "gitCommit"
  | "directory"
  | "fileCreation"
  | "fileRemoval"
  | "directoryRemoval"
  | "entryKind"
> & { readonly measurementSessions: MeasurementSessions };

export const createToolPorts = (
  node: NodePorts & ToolPaths & { readonly settingsFile: RepoPath },
): ToolPorts => {
  const { measurementSessions, settingsFile, ...given } = node;
  const host = {
    ...given,
    ...createSessionClosingWrites({ ...given, sessions: measurementSessions }),
  };
  const { recordsFolder, versionOneSettingsFile } = node;
  const exceptionRepositories = createExceptionRepositories(host);
  return {
    ...host,
    ...runnerEnginesOver({ runnerModuleOf: runnerModuleAt }),
    exceptionRepositoryOf: exceptionRepositories,
    exceptionEntryParser,
    selectionRepositoryOf: (request) =>
      createDiskSelectionRepository({ ...request, selectionFile: versionOneSettingsFile }),
    shownPathOfRepository,
    stagesOver: (request) => createVersionTwoStages({ ...request, settingsFile }),
    childMeasuredStagesOver: createChildMeasuredStagesOver({
      settingsFile,
      createEngines: (locations) =>
        createChildEnginesStage({ ...locations, sessions: measurementSessions }),
    }),
    measurementSessions,
    recordsSourceOf: createVersionOneAwareRecordsSource({
      recordsFolder,
      selectionFile: versionOneSettingsFile,
      recordsSourceOf: (request) => createRecordsFolder({ ...request, recordsFolder }),
      createExceptionBaseReader: createExceptionBaseReader({
        git: node.git,
        gitTree: node.gitTree,
        exceptionsFile: node.exceptionsFile,
        exceptionsFolder: node.exceptionsFolder,
      }),
    }),
    recordsReader: createRecordsReader({ recordsFolder }),
    recordsEditor,
    createFoundTreeRecordsSourceFactory: createFoundTreeRecordsSourceFactory({
      recordsFolder,
      selectionFile: versionOneSettingsFile,
    }),
    mapLoadFailureToDetail,
    boundCatalogueOf: createBoundCatalogueOf({ directory: node.directory }),
    settingsFormat: SETTINGS_FILE_FORMAT,
    settingsSourcesOf: createSettingsSources,
    checkPieceSourceOf: createCheckPieceSource,
  };
};
