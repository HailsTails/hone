import type { UpgradeArguments } from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import { moduleExtensionOf } from "../application/ports/host/module-extension.ts";
import type { RecordsFolderContent } from "../application/ports/records/records-source-of.ts";
import type { CheckReportPointers } from "../application/ports/upgrade/proof-runs.ts";
import type { UpgradeCarriedOver } from "../application/ports/upgrade/upgrade-carried-over.ts";
import type { MeasureVersionOneProjection } from "../application/ports/upgrade/version-one-measurement.ts";
import {
  readToolUpgradeContent,
  type UpgradeCatalogueReads,
} from "../application/upgrade/command/tool-upgrade-content.ts";
import type { FoundTreeChanges } from "../application/upgrade/found-tree/found-tree-git.ts";
import { createFoundTreeRunReach } from "../application/upgrade/found-tree/found-tree-reach.ts";
import { createFoundTreeStages } from "../application/upgrade/found-tree/found-tree-stages.ts";
import { upgradeProof } from "../application/upgrade/proof/upgrade-proof.ts";
import { createRunLoadFailure } from "../domain/report/run-load-failure.ts";
import { SETTINGS_FILE_NAME } from "../domain/settings/settings-file.ts";
import { VERSION_ONE_PROJECTION_FILE_NAME } from "../domain/settings/upgrade/version-one-file-names.ts";
import { parseUpgradeArguments } from "../infrastructure/command-line/arguments/command-arguments.ts";
import { createRemedyLocation } from "../infrastructure/command-line/arguments/tool-invocations.ts";
import { createNamedConfigurationRunLoader } from "../infrastructure/engines/protocol/checks/load-named-configuration-run.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createImportSpecifierSitesLoader } from "../infrastructure/engines/protocol/syntax/load-import-specifier-sites.ts";
import { settingsListEditor } from "../infrastructure/hone-config-file/settings-list-editor.ts";
import { readSettingsFileText } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createSettingsText } from "../infrastructure/hone-config-file/settings-text.ts";
import { repoPathSchema } from "../infrastructure/hone-records-folder/repo-path.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  mapVersionTwoUpgradeToOutcome,
  mapCarriedToUpgradeOutcome,
} from "../infrastructure/printed-report/upgrade/upgrade-success-text.ts";
import { readRecordsOnDisk } from "../infrastructure/upgrade/discipline-exceptions-folder/version-one-records-on-disk.ts";
import { createVersionOneEslintMeasurement } from "../infrastructure/upgrade/eslint-measurement/version-one-eslint-measurement.ts";
import { createProofRuns } from "../infrastructure/upgrade/proof/proof-runs.ts";
import { createImportsRewriterOf } from "../infrastructure/upgrade/team-layout/imports-rewriter.ts";
import { createItemFileTexts } from "../infrastructure/upgrade/team-layout/item-file-texts.ts";
import { versionOneTeamLayoutsOf } from "../infrastructure/upgrade/team-layout/version-one-team-layout.ts";
import { readShippedCatalogue } from "../infrastructure/upgrade/version-one-clauses/shipped-catalogue.ts";
import { readUpgradeRuleSetCatalogues } from "../infrastructure/upgrade/version-one-clauses/upgrade-rule-set-catalogues.ts";
import { readRunSettings } from "../infrastructure/upgrade/version-one-settings/run-settings-reader.ts";
import { readVersionOne } from "../infrastructure/upgrade/version-one-settings/version-one-reading.ts";
import type { FoundTreeReach } from "../operations/upgrade/record-commands.ts";
import {
  type UpgradeInput,
  type UpgradePorts,
  runUpgrade,
} from "../operations/upgrade/run-upgrade-command.ts";
import {
  runVersionTwoUpgrade,
  type VersionTwoUpgrade,
} from "../operations/upgrade/run-version-two-upgrade.ts";
import { createCheckCommands, createReportPages } from "./check-command.ts";
import {
  createCommandRunFailure,
  createUpgradeLoadFailure,
  loadFailed,
  type ToolCommand,
} from "./composed-command.ts";
import { runRuleSetItemsUpgrade } from "./rule-set-items-upgrade.ts";
import type { ToolInvocation, ToolPaths, ToolPorts, VersionOneToolPorts } from "./tool-ports.ts";
import {
  createRepositoryLocated,
  createRepositoryStages,
  type VersionTwoRepositoryPorts,
} from "./version-two-repository.ts";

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
    command: ports,
  });
  const createRecordsSource = ({ content }: { readonly content: RecordsFolderContent }) =>
    found.recordsSourceOf({
      fileText: ports.fileText,
      git: ports.git,
      gitTree: ports.gitTree,
      directory: ports.directory,
      path: ports.path,
      repoRoot: located.repoRoot,
      installRoot: located.installRoot,
      content,
    });
  return {
    stages: {
      ...createRepositoryStages({
        ports: {
          ...ports,
          stagesOver: ports.childMeasuredStagesOver,
          git: { ...ports.git, trackedEntries: found.git.trackedEntries },
        },
        moduleUrl: command.moduleUrl,
        located,
      }),
      ...createFoundTreeStages({ sourceFor: createRecordsSource }),
    },
    recordsSourceFor: createRecordsSource,
  };
};

export const createUpgradeReportPointers = (
  request: Pick<Placed, "ports" | "located" | "command">,
): CheckReportPointers => ({
  ...createCheckCommands({
    ...createRemedyLocation({
      path: request.ports.path,
      repo: request.located.repoRoot,
      invocation: request.command.remedyInvocation,
    }),
    base: { kind: "none" },
    forfeiture: undefined,
  }),
  ...createReportPages({ ports: request.ports, located: request.located }),
});

const createUpgradeMeasurement = (request: Placed): MeasureVersionOneProjection => {
  const { ports, command, located } = request;
  return createVersionOneEslintMeasurement({
    loadNamedConfigurationRun: createNamedConfigurationRunLoader({
      runnerModuleOf: runnerModuleAt,
      location: {
        engine: "eslint",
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

const createUpgradeImportsRewriter = (request: Placed) =>
  createImportsRewriterOf({
    loadSites: createImportSpecifierSitesLoader({
      runnerModuleOf: runnerModuleAt,
      location: {
        engine: "walker",
        modules: request.ports.modules,
        path: request.ports.path,
        installRoot: request.located.installRoot,
        moduleExtension: moduleExtensionOf({ moduleUrl: request.command.moduleUrl }),
      },
    }),
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  });

export const createToolUpgradeReads = (request: {
  readonly ports: Pick<UpgradeCommandPorts, "fileText" | "path" | "directory" | "boundCatalogueOf">;
  readonly located: Placed["located"];
}): UpgradeCatalogueReads => {
  const { ports, located } = request;
  const { fileText, path } = ports;
  return {
    fileText,
    path,
    installRoot: located.installRoot,
    boundCatalogueOf: ports.boundCatalogueOf,
    readToolCatalogue: () =>
      readShippedCatalogue({
        fileText,
        directory: ports.directory,
        path,
        installRoot: located.installRoot,
      }),
    readTeamCatalogues: (teamRuleSets) =>
      readUpgradeRuleSetCatalogues({
        ...located,
        ...teamRuleSets,
        fileText,
        directory: ports.directory,
        path,
      }),
  };
};

export const createUpgradeInput = (
  request: Placed &
    UpgradeFiles & {
      readonly pointers: CheckReportPointers;
    },
): UpgradeInput => {
  const { ports, command, located, settingsFile } = request;
  const { fileText, path } = ports;
  return {
    command: { ...ports, moduleUrl: command.moduleUrl },
    ports,
    measureVersionOne: createUpgradeMeasurement(request),
    located,
    runSettingsOf: ({ repoRoot }) =>
      readRunSettings({ fileText, repoRoot, selectionFile: ports.versionOneSettingsFile }),
    readToolUpgradeContent: () => readToolUpgradeContent(createToolUpgradeReads(request)),
    versionOneTeamLayoutsOf: (teamRuleSets) =>
      versionOneTeamLayoutsOf({
        ...located,
        ...teamRuleSets,
        fileText,
        directory: ports.directory,
        path,
      }),
    createItemFileTexts,
    importsRewriterOf: createUpgradeImportsRewriter(request),
    ...createVersionOneReads(ports),
    proofRunsOf: createProofRuns,
    proofOf: upgradeProof,
    foundTreeReach: (changes) => createFoundTreeReach({ ...request, ...changes }),
    settingsText: createSettingsText({ fileText, path, repoRoot: located.repoRoot, settingsFile }),
    settingsListEditor,
    pointers: request.pointers,
    settingsFile,
    versionOneProjectionFile: request.versionOneProjectionFile,
    recordsFolder: ports.recordsFolder,
  };
};

export const UPGRADE_FILES: UpgradeFiles = {
  settingsFile: repoPathSchema.parse(SETTINGS_FILE_NAME),
  versionOneProjectionFile: repoPathSchema.parse(VERSION_ONE_PROJECTION_FILE_NAME),
};

export const UPGRADE: ToolCommand<UpgradeArguments, Upgraded, UpgradeCommandPorts> = {
  parse: parseUpgradeArguments,
  run: async ({ command, ports, parsed }) => {
    const located = createRepositoryLocated({
      path: ports.path,
      moduleUrl: command.moduleUrl,
      repo: parsed.repo,
      entry: "command",
    });
    if (located.outcome === "failed") {
      return loadFailed({ failure: located.error });
    }
    const placed = { ports, command, located: located.value };
    const pointers = createUpgradeReportPointers(placed);
    const upgraded = await runUpgrade(
      createUpgradeInput({ ...placed, pointers, ...UPGRADE_FILES }),
    );
    if (upgraded.outcome === "ok") {
      return { outcome: "ok", value: { located: located.value, carried: upgraded.value } };
    }
    return upgraded.error.stopped === "load-failed"
      ? createUpgradeLoadFailure({ failure: upgraded.error.failure })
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

type SettingsFormatUpgradePorts = Pick<
  ToolPorts,
  "fileText" | "directory" | "path" | "settingsFormat"
>;

export const VERSION_TWO_UPGRADE: ToolCommand<
  UpgradeArguments,
  VersionTwoUpgrade,
  SettingsFormatUpgradePorts
> = {
  parse: parseUpgradeArguments,
  run: ({ command, ports, parsed }) => {
    const located = createRepositoryLocated({
      path: ports.path,
      moduleUrl: command.moduleUrl,
      repo: parsed.repo,
      entry: "command",
    });
    if (located.outcome === "failed")
      return Promise.resolve(loadFailed({ failure: located.error }));
    const { repoRoot } = located.value;
    const upgraded = runVersionTwoUpgrade({
      ports: {
        readSettingsFile: () =>
          readSettingsFileText({ fileText: ports.fileText, path: ports.path, repoRoot }),
        fileText: ports.fileText,
        settingsFormat: ports.settingsFormat,
        moveRuleSetItems: ({ ruleSets }) =>
          runRuleSetItemsUpgrade({ ports, located: located.value, ruleSets }),
      },
      repoRoot,
    });
    if (upgraded.outcome === "ok") return Promise.resolve(upgraded);
    return Promise.resolve(
      createCommandRunFailure({ failure: createRunLoadFailure({ source: upgraded.error }) }),
    );
  },
  print: ({ ports, produced }) =>
    mapVersionTwoUpgradeToOutcome({
      layers: produced.layers.kind,
      moved: produced.moved.map(({ path }) => path),
      repoRoot: produced.repoRoot,
      path: ports.path,
    }),
};
