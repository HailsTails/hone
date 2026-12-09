import type { UpgradeArguments } from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import { moduleExtensionOf } from "../application/ports/host/module-extension.ts";
import type { CheckReportPointers } from "../application/ports/upgrade/proof-runs.ts";
import type { UpgradeCarriedOver } from "../application/ports/upgrade/upgrade-carried-over.ts";
import type { MeasureVersionOneProjection } from "../application/ports/upgrade/version-one-measurement.ts";
import type { FoundTreeChanges } from "../application/upgrade/found-tree/found-tree-git.ts";
import { createFoundTreeRunReach } from "../application/upgrade/found-tree/found-tree-reach.ts";
import { createFoundTreeStages } from "../application/upgrade/found-tree/found-tree-stages.ts";
import { upgradeProof } from "../application/upgrade/proof/upgrade-proof.ts";
import {
  type LayersListUpgrade,
  runLayersListUpgrade,
} from "../application/upgrade/settings-format/layers-list-upgrade.ts";
import type { SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import type { LoadFailure } from "../domain/report/load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { Result } from "../domain/result.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import {
  SETTINGS_FILE_NAME,
  type SettingsFileFault,
  VERSION_ONE_PROJECTION_FILE_NAME,
} from "../domain/settings/settings-file.ts";
import { parseUpgradeArguments } from "../infrastructure/command-line/arguments/command-arguments.ts";
import { proofRunsOf } from "../infrastructure/command-line/proof-runs.ts";
import { itemTextFrom } from "../infrastructure/content-files/item-folders/item-text.ts";
import { shippedCataloguesOf } from "../infrastructure/content-files/symptom-catalogues/shipped-catalogues.ts";
import { upgradeRuleSetCataloguesOf } from "../infrastructure/content-files/symptom-catalogues/upgrade-rule-set-catalogues.ts";
import { readRecordsOnDisk } from "../infrastructure/discipline-exceptions-folder/version-one-records-on-disk.ts";
import { readRunSettings } from "../infrastructure/disciplines-file/run-settings-reader.ts";
import { readVersionOne } from "../infrastructure/disciplines-file/version-one-reading.ts";
import { createNamedConfigurationRunLoader } from "../infrastructure/engines/protocol/checks/load-named-configuration-run.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createImportSpecifierSitesLoader } from "../infrastructure/engines/protocol/syntax/load-import-specifier-sites.ts";
import { excludeEntriesEditor } from "../infrastructure/hone-config-file/exclude-entries-editor.ts";
import { LAYERS_OBJECT_FORM } from "../infrastructure/hone-config-file/layers-object-form.ts";
import { readSettingsDocument } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createSettingsText } from "../infrastructure/hone-config-file/settings-text.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  NO_VERSION_ONE_FILES,
  LAYERS_LIST_WRITTEN,
  mapCarriedToUpgradeOutcome,
} from "../infrastructure/printed-report/upgrade/upgrade-success-text.ts";
import { createVersionOneEslintMeasurement } from "../infrastructure/upgrade/eslint-measurement/version-one-eslint-measurement.ts";
import { createImportsRewriterOf } from "../infrastructure/upgrade/team-layout/imports-rewriter.ts";
import { versionOneTeamLayoutsOf } from "../infrastructure/upgrade/team-layout/version-one-team-layout.ts";
import type { FoundTreeReach } from "../operations/upgrade/record-commands.ts";
import {
  type UpgradeInput,
  type UpgradePorts,
  runUpgrade,
} from "../operations/upgrade/run-upgrade-command.ts";
import { createCheckCommands, createReportPages } from "./check-command.ts";
import {
  type CommandFailure,
  loadFailed,
  runFailed,
  type ToolCommand,
} from "./composed-command.ts";
import type { ToolInvocation, ToolPaths, ToolPorts, VersionOneToolPorts } from "./tool-ports.ts";
import {
  repositoryLocatedOf,
  createRepositoryStages,
  type VersionTwoRepositoryPorts,
} from "./version-two-repository.ts";
import { createWrittenRepoPath, type WrittenRepoPathRefused } from "./written-repo-path.ts";

export type UpgradeCommandPorts = VersionOneToolPorts &
  VersionTwoRepositoryPorts &
  Pick<
    ToolPorts,
    | keyof UpgradePorts
    | keyof ToolPaths
    | "createFoundTreeRecordsSourceFactory"
    | "childMeasuredStagesOver"
  >;

type Placed = {
  readonly ports: UpgradeCommandPorts;
  readonly command: ToolInvocation;
  readonly located: RepositoryLocated;
};

type Upgraded = { readonly located: RepositoryLocated; readonly carried: UpgradeCarriedOver };

export const createFoundTreeReach = (request: Placed & FoundTreeChanges): FoundTreeReach => {
  const { ports, command, located, written, removed } = request;
  const found = createFoundTreeRunReach({
    written,
    removed,
    recordsSourceOf: ports.recordsSourceOf,
    createFoundTreeRecordsSourceFactory: ports.createFoundTreeRecordsSourceFactory,
    loadFailureDetail: ports.loadFailureDetail,
    command: ports,
  });
  const createRecordsSource = ({ catalogue }: { readonly catalogue: SymptomCatalogue }) =>
    found.recordsSourceOf({
      fileText: ports.fileText,
      git: ports.git,
      gitTree: ports.gitTree,
      directory: ports.directory,
      repoRoot: located.repoRoot,
      catalogue,
    });
  return {
    stages: {
      ...createRepositoryStages({
        ports: {
          ...ports,
          stagesOver: ports.childMeasuredStagesOver,
          git: { ...ports.git, trackedPaths: found.git.trackedPaths },
        },
        moduleUrl: command.moduleUrl,
        located,
      }),
      ...createFoundTreeStages({
        sourceFor: createRecordsSource,
        recordsReader: ports.recordsReader,
      }),
    },
    recordsSourceFor: createRecordsSource,
  };
};

export const createUpgradeReportPointers = (
  request: Placed,
): Result<CheckReportPointers, LoadFailure> => {
  const { ports, command, located } = request;
  const commands = createCheckCommands({
    path: ports.path,
    moduleUrl: command.moduleUrl,
    repoRoot: located.repoRoot,
    arguments: { base: { kind: "none" }, forfeiture: undefined },
  });
  return commands.outcome === "failed"
    ? commands
    : {
        outcome: "ok",
        value: { ...commands.value, ...createReportPages({ ports, located }) },
      };
};

const createUpgradeMeasurement = (request: Placed): MeasureVersionOneProjection => {
  const { ports, command, located } = request;
  return createVersionOneEslintMeasurement({
    loadNamedConfigurationRun: createNamedConfigurationRunLoader({
      runnerModuleOf: runnerModuleAt,
      location: {
        installRoot: located.installRoot,
        moduleExtension: moduleExtensionOf({ moduleUrl: command.moduleUrl }),
        modules: ports.modules,
        path: ports.path,
      },
    }),
  });
};

type UpgradeFiles = Pick<UpgradeInput, "settingsFile" | "versionOneProjectionFile">;

export const createVersionOneReads = (
  ports: Pick<
    UpgradeCommandPorts,
    | "fileText"
    | "path"
    | "directory"
    | "versionOneSettingsFile"
    | "exceptionsFile"
    | "exceptionsFolder"
  >,
): Pick<UpgradeInput, "recordsOnDiskOf" | "versionOneReadOf"> => ({
  recordsOnDiskOf: ({ repoRoot }) =>
    readRecordsOnDisk({
      repoRoot,
      exceptionsFile: ports.exceptionsFile,
      exceptionsFolder: ports.exceptionsFolder,
      fileText: ports.fileText,
      directory: ports.directory,
    }),
  versionOneReadOf: (read) =>
    readVersionOne({
      ...read,
      fileText: ports.fileText,
      versionOneSettingsFile: ports.versionOneSettingsFile,
    }),
});

export const createUpgradeInput = (
  request: Placed &
    UpgradeFiles & {
      readonly pointers: CheckReportPointers;
    },
): UpgradeInput => {
  const { ports, command, located, settingsFile } = request;
  const { fileText, path } = ports;
  const moduleExtension = moduleExtensionOf({ moduleUrl: command.moduleUrl });
  return {
    command: { ...ports, moduleUrl: command.moduleUrl },
    ports,
    measureVersionOne: createUpgradeMeasurement(request),
    located,
    runSettingsOf: ({ repoRoot }) =>
      readRunSettings({ fileText, repoRoot, selectionFile: ports.versionOneSettingsFile }),
    catalogues: () =>
      shippedCataloguesOf({
        fileText,
        directory: ports.directory,
        path,
        installRoot: located.installRoot,
      }),
    externalCataloguesOf: (teamRuleSets) =>
      upgradeRuleSetCataloguesOf({
        ...located,
        ...teamRuleSets,
        fileText,
        directory: ports.directory,
        path,
      }),
    versionOneTeamLayoutsOf: (teamRuleSets) =>
      versionOneTeamLayoutsOf({
        ...located,
        ...teamRuleSets,
        fileText,
        directory: ports.directory,
        path,
      }),
    itemTextOf: itemTextFrom,
    importsRewriterOf: createImportsRewriterOf({
      loadSites: createImportSpecifierSitesLoader({
        modules: ports.modules,
        path,
        installRoot: located.installRoot,
        moduleExtension,
      }),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    }),
    ...createVersionOneReads(ports),
    proofRunsOf,
    proofOf: upgradeProof,
    foundTreeReach: (changes) => createFoundTreeReach({ ...request, ...changes }),
    settingsText: createSettingsText({ fileText, path, repoRoot: located.repoRoot, settingsFile }),
    excludeEntriesEditor,
    pointers: request.pointers,
    settingsFile,
    versionOneProjectionFile: request.versionOneProjectionFile,
    recordsFolder: ports.recordsFolder,
  };
};

export const createUpgradeFiles = (): Result<UpgradeFiles, WrittenRepoPathRefused> => {
  const files = everyOk({
    entries: [SETTINGS_FILE_NAME, VERSION_ONE_PROJECTION_FILE_NAME] as const,
    resolve: createWrittenRepoPath,
  });
  if (files.outcome === "failed") {
    return files;
  }
  const [settingsFile, versionOneProjectionFile] = files.value;
  return { outcome: "ok", value: { settingsFile, versionOneProjectionFile } };
};

export const UPGRADE: ToolCommand<UpgradeArguments, Upgraded, UpgradeCommandPorts> = {
  parse: parseUpgradeArguments,
  run: async ({ command, ports, parsed }) => {
    const located = repositoryLocatedOf({
      path: ports.path,
      moduleUrl: command.moduleUrl,
      repo: parsed.repo,
    });
    if (located.outcome === "failed") {
      return loadFailed({ failure: located.error });
    }
    const placed = { ports, command, located: located.value };
    const pointers = createUpgradeReportPointers(placed);
    if (pointers.outcome === "failed") {
      return loadFailed({ failure: pointers.error });
    }
    const files = createUpgradeFiles();
    if (files.outcome === "failed") {
      return loadFailed({ failure: files.error });
    }
    const upgraded = await runUpgrade(
      createUpgradeInput({ ...placed, pointers: pointers.value, ...files.value }),
    );
    if (upgraded.outcome === "ok") {
      return { outcome: "ok", value: { located: located.value, carried: upgraded.value } };
    }
    return upgraded.error.stopped === "load-failed"
      ? loadFailed({ failure: upgraded.error.failure })
      : {
          outcome: "failed",
          error: {
            failed: "upgrade",
            failure: upgraded.error.failure,
            repoRoot: located.value.repoRoot,
          },
        };
  },
  print: ({ ports, produced }) =>
    mapCarriedToUpgradeOutcome({
      carried: produced.carried,
      repoRoot: produced.located.repoRoot,
      path: ports.path,
    }),
};

type SettingsFormatUpgradePorts = Pick<ToolPorts, "fileText" | "path" | "settingsFormat">;

const mapSettingsFaultToFailure = (request: {
  readonly fault: SettingsFileFault;
  readonly path: string;
  readonly repoRoot: AbsolutePath;
}): Result<never, CommandFailure> => {
  const { fault, path, repoRoot } = request;
  switch (fault.kind) {
    case "malformed":
      return loadFailed({ failure: { kind: "file-malformed", path, detail: fault.detail } });
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
      return loadFailed({ failure: fault });
    case "layers-object-form":
      return runFailed({
        failure: {
          context: "shared",
          failure: { kind: "upgrade-needed", path, outdated: "layers-object-form" },
        },
        repoRoot,
      });
  }
};

export const VERSION_TWO_UPGRADE: ToolCommand<
  UpgradeArguments,
  LayersListUpgrade,
  SettingsFormatUpgradePorts
> = {
  parse: parseUpgradeArguments,
  run: ({ command, ports, parsed }) => {
    const located = repositoryLocatedOf({
      path: ports.path,
      moduleUrl: command.moduleUrl,
      repo: parsed.repo,
    });
    if (located.outcome === "failed")
      return Promise.resolve(loadFailed({ failure: located.error }));
    const { repoRoot } = located.value;
    const settings = readSettingsDocument({ fileText: ports.fileText, path: ports.path, repoRoot });
    if (settings.outcome === "failed")
      return Promise.resolve(loadFailed({ failure: settings.error }));
    const upgraded = runLayersListUpgrade({
      document: settings.value.document,
      objectForm: LAYERS_OBJECT_FORM,
      settingsFormat: ports.settingsFormat,
    });
    if (upgraded.outcome === "failed")
      return Promise.resolve(
        mapSettingsFaultToFailure({ fault: upgraded.error, path: settings.value.path, repoRoot }),
      );
    if (upgraded.value.kind === "unchanged") return Promise.resolve(upgraded);
    const written = ports.fileText.write({ path: settings.value.path, text: upgraded.value.text });
    return Promise.resolve(
      written.outcome === "failed"
        ? loadFailed({
            failure: {
              kind: "file-unwritable",
              path: written.error.path,
              detail: written.error.detail,
            },
          })
        : upgraded,
    );
  },
  print: ({ produced }) =>
    produced.kind === "unchanged" ? NO_VERSION_ONE_FILES : LAYERS_LIST_WRITTEN,
};
