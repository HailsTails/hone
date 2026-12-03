import {
  BUILT_MODULE_EXTENSION,
  type ModuleExtension,
} from "../../../application/ports/host/module-extension.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";

export type InstallEntry = "api" | "command" | "runner";

export const INSTALL_INFRASTRUCTURE_SEGMENTS: readonly string[] = ["src", "infrastructure"];

export const INSTALL_ENGINES_SEGMENTS: readonly string[] = [
  ...INSTALL_INFRASTRUCTURE_SEGMENTS,
  "engines",
];

const RUNNER_FOLDER = "runner";

export const createRunnerFolderSegments = (request: {
  readonly installRoot: string;
  readonly mechanism: EngineId;
}): readonly string[] => [
  request.installRoot,
  ...INSTALL_ENGINES_SEGMENTS,
  request.mechanism,
  RUNNER_FOLDER,
];

export const createSharedPluginFolderSegments = (request: {
  readonly installRoot: string;
}): readonly string[] => [
  request.installRoot,
  ...INSTALL_ENGINES_SEGMENTS,
  "protocol",
  "plugin-rules",
];

export const FOLDERS_BETWEEN_INSTALL_ROOT_AND_ENTRY: Readonly<Record<InstallEntry, number>> = {
  api: 1,
  command: 1,
  runner: [...INSTALL_ENGINES_SEGMENTS, "mechanism", RUNNER_FOLDER].length,
};

export type InstallForm = "package" | "source";

export const installFormOf = (request: {
  readonly moduleExtension: ModuleExtension;
}): InstallForm => (request.moduleExtension === BUILT_MODULE_EXTENSION ? "package" : "source");

export const runnerModuleSegmentsOf = (request: {
  readonly installRoot: string;
  readonly mechanism: EngineId;
  readonly moduleExtension: ModuleExtension;
}): readonly string[] => [
  ...createRunnerFolderSegments(request),
  `runner${request.moduleExtension}`,
];

export const createMeasurementEntrySegments = (request: {
  readonly installRoot: string;
  readonly moduleExtension: ModuleExtension;
}): readonly string[] => [
  request.installRoot,
  "src",
  `measure-engines.process${request.moduleExtension}`,
];
