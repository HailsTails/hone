import { RECORDS_FOLDER } from "../domain/records/hone-records/records-layout.ts";
import { isRepoPath } from "../domain/repository/repo-path.ts";
import type { Result } from "../domain/result.ts";
import { isEveryValue } from "../domain/settings/every-value.ts";
import {
  SETTINGS_FILE_NAME,
  VERSION_ONE_EXCEPTIONS_FILE_NAME,
  VERSION_ONE_EXCEPTIONS_FOLDER_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../domain/settings/settings-file.ts";
import { createDefaultMeasurementExecutionPort } from "../infrastructure/engines/protocol/child-measurement/child-measurement.ts";
import {
  createDefaultGitCommitPort,
  createDefaultGitPort,
  createDefaultGitTreePort,
} from "../infrastructure/git/git-port.ts";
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
  commandOf,
  createStartUpFailedCommand,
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
} from "./version-chosen-command.ts";
import { createWrittenRepoPathsRefused, type WrittenRepoPathRefused } from "./written-repo-path.ts";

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
  settingsFile: SETTINGS_FILE_NAME,
  recordsFolder: RECORDS_FOLDER,
  versionOneSettingsFile: VERSION_ONE_SETTINGS_FILE_NAME,
  exceptionsFile: VERSION_ONE_EXCEPTIONS_FILE_NAME,
  exceptionsFolder: VERSION_ONE_EXCEPTIONS_FOLDER_NAME,
} as const;

const createInstalledPorts = (): Result<ToolPorts, WrittenRepoPathRefused> => {
  if (!isEveryValue(TOOL_PATHS, isRepoPath)) {
    return createWrittenRepoPathsRefused({ texts: TOOL_PATHS });
  }
  return { outcome: "ok", value: createToolPorts({ ...NODE_PORTS, ...TOOL_PATHS }) };
};

export const INSTALLED_PORTS: Result<ToolPorts, WrittenRepoPathRefused> = createInstalledPorts();

export const createToolSubcommands = (ports: ToolPorts): Subcommands => ({
  check: createNamedSettingsCommand({ ports, run: commandOf({ tool: CHECK_COMMAND, ports }) }),
  project: createNamedSettingsCommand({
    ports,
    run: commandOf({ tool: VERSION_TWO_PROJECT, ports }),
  }),
  "record-debt": createNamedSettingsCommand({
    ports,
    run: commandOf({ tool: VERSION_TWO_RECORD_DEBT, ports }),
  }),
  "prune-debt": createNamedSettingsCommand({
    ports,
    run: commandOf({ tool: VERSION_TWO_PRUNE_DEBT, ports }),
  }),
  authorise: settingsRequiringCommandOf({
    ports,
    versionOne: commandOf({ tool: VERSION_TWO_NEEDED, ports }),
    versionTwo: commandOf({ tool: AUTHORISE, ports }),
  }),
  explain: createNamedSettingsCommand({ ports, run: commandOf({ tool: EXPLAIN, ports }) }),
  "split-records": settingsRequiringCommandOf({
    ports,
    versionOne: commandOf({ tool: SPLIT_RECORDS, ports }),
    versionTwo: createNotReadyCommand({
      command: "split-records",
      settingsFile: ports.settingsFile,
    }),
  }),
  upgrade: settingsRequiringCommandOf({
    ports,
    versionOne: commandOf({ tool: UPGRADE, ports }),
    versionTwo: commandOf({ tool: VERSION_TWO_UPGRADE, ports }),
  }),
});

export const createInstalledToolCommand = (ports: ToolPorts): ToolEntry =>
  createToolCommand({
    subcommands: createToolSubcommands(ports),
    ports,
    remedyInvocation: "installed-hone",
  });

export const runToolCommand: ToolEntry =
  INSTALLED_PORTS.outcome === "ok"
    ? createInstalledToolCommand(INSTALLED_PORTS.value)
    : createStartUpFailedCommand({ failure: INSTALLED_PORTS.error });
