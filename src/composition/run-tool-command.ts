import { createDefaultMeasurementExecutionPort } from "../infrastructure/engines/protocol/child-measurement/child-measurement.ts";
import {
  createDefaultGitCommitPort,
  createDefaultGitPort,
  createDefaultGitTreePort,
} from "../infrastructure/git/git-port.ts";
import { SETTINGS_FILE } from "../infrastructure/hone-config-file/settings-sources.ts";
import { RECORDS_FOLDER_PATH } from "../infrastructure/hone-records-folder/folder-layout/records-folder.ts";
import { createDefaultDirectoryRemovalPort } from "../infrastructure/node/file-system/directory-removal-port.ts";
import { createDefaultFileCreationPort } from "../infrastructure/node/file-system/file-creation-port.ts";
import { createDefaultFileRemovalPort } from "../infrastructure/node/file-system/file-removal-port.ts";
import {
  createDefaultDirectoryPort,
  createDefaultEntryKindPort,
} from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../infrastructure/node/path-port.ts";
import { VERSION_ONE_EXCEPTIONS } from "../infrastructure/upgrade/discipline-exceptions-folder/version-one-records-on-disk.ts";
import { VERSION_ONE_SETTINGS_FILE } from "../infrastructure/upgrade/version-one-settings/version-one-reading.ts";
import { CHECK_COMMAND } from "./check-command.ts";
import {
  AUTHORISE,
  SPLIT_RECORDS,
  VERSION_TWO_NEEDED,
  VERSION_TWO_PROJECT,
  VERSION_TWO_PRUNE_DEBT,
  VERSION_TWO_RECORD_DEBT,
} from "./commands.ts";
import {
  type ToolEntry,
  createCommandHandler,
  type Subcommands,
  createToolCommand,
} from "./composed-command.ts";
import { EXPLAIN } from "./explain-command.ts";
import { createToolPorts, type NodePorts } from "./installed-ports.ts";
import type { ToolPorts } from "./tool-ports.ts";
import { UPGRADE, VERSION_TWO_UPGRADE } from "./upgrade-command.ts";
import {
  createNotReadyCommand,
  settingsRequiringCommandOf,
  createNamedSettingsCommand,
} from "./upgrade/version-chosen-command.ts";

const NODE_PORTS: NodePorts = {
  path: createDefaultPathPort({}),
  fileText: createDefaultFileTextPort({}),
  modules: createDefaultModuleLoaderPort({}),
  git: createDefaultGitPort(),
  gitTree: createDefaultGitTreePort(),
  gitCommit: createDefaultGitCommitPort(),
  directory: createDefaultDirectoryPort({}),
  fileCreation: createDefaultFileCreationPort(),
  fileRemoval: createDefaultFileRemovalPort({}),
  directoryRemoval: createDefaultDirectoryRemovalPort(),
  entryKind: createDefaultEntryKindPort({}),
  measurementExecution: createDefaultMeasurementExecutionPort(),
};

const TOOL_PATHS = {
  settingsFile: SETTINGS_FILE,
  recordsFolder: RECORDS_FOLDER_PATH,
  versionOneSettingsFile: VERSION_ONE_SETTINGS_FILE,
  exceptionsFile: VERSION_ONE_EXCEPTIONS.exceptionsFile,
  exceptionsFolder: VERSION_ONE_EXCEPTIONS.exceptionsFolder,
};

export const INSTALLED_PORTS: ToolPorts = createToolPorts({ ...NODE_PORTS, ...TOOL_PATHS });

export const createToolSubcommands = (ports: ToolPorts): Subcommands => ({
  check: createNamedSettingsCommand({
    ports,
    run: createCommandHandler({ tool: CHECK_COMMAND, ports }),
  }),
  project: createNamedSettingsCommand({
    ports,
    run: createCommandHandler({ tool: VERSION_TWO_PROJECT, ports }),
  }),
  "record-debt": createNamedSettingsCommand({
    ports,
    run: createCommandHandler({ tool: VERSION_TWO_RECORD_DEBT, ports }),
  }),
  "prune-debt": createNamedSettingsCommand({
    ports,
    run: createCommandHandler({ tool: VERSION_TWO_PRUNE_DEBT, ports }),
  }),
  authorise: settingsRequiringCommandOf({
    ports,
    versionOne: createCommandHandler({ tool: VERSION_TWO_NEEDED, ports }),
    versionTwo: createCommandHandler({ tool: AUTHORISE, ports }),
  }),
  explain: createNamedSettingsCommand({
    ports,
    run: createCommandHandler({ tool: EXPLAIN, ports }),
  }),
  "split-records": settingsRequiringCommandOf({
    ports,
    versionOne: createCommandHandler({ tool: SPLIT_RECORDS, ports }),
    versionTwo: createNotReadyCommand({
      command: "split-records",
      settingsFile: ports.settingsFile,
      ports,
    }),
  }),
  upgrade: settingsRequiringCommandOf({
    ports,
    versionOne: createCommandHandler({ tool: UPGRADE, ports }),
    versionTwo: createCommandHandler({ tool: VERSION_TWO_UPGRADE, ports }),
  }),
});

export const createInstalledToolCommand = (ports: ToolPorts): ToolEntry =>
  createToolCommand({
    subcommands: createToolSubcommands(ports),
    ports,
    remedyInvocation: "installed-hone",
  });

export const runToolCommand: ToolEntry = createInstalledToolCommand(INSTALLED_PORTS);
