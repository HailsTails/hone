import type { UpgradeArguments } from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import { moduleExtensionOf } from "../application/ports/host/module-extension.ts";
import type { RecordsFolderContent } from "../application/ports/records/records-source-of.ts";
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
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { isRepoPath } from "../domain/repository/repo-path.ts";
import type { Result } from "../domain/result.ts";
import { isEveryValue } from "../domain/settings/every-value.ts";
import {
  SETTINGS_FILE_NAME,
  type SettingsFileFault,
  VERSION_ONE_PROJECTION_FILE_NAME,
} from "../domain/settings/settings-file.ts";
import { parseUpgradeArguments } from "../infrastructure/command-line/arguments/command-arguments.ts";
import { createRemedyLocation } from "../infrastructure/command-line/arguments/tool-invocations.ts";
import { createProofRuns } from "../infrastructure/command-line/proof-runs.ts";
import { createItemFileTexts } from "../infrastructure/content-files/item-folders/item-text.ts";
import { readShippedCatalogues } from "../infrastructure/content-files/symptom-catalogues/shipped-catalogues.ts";
import { upgradeRuleSetCataloguesOf } from "../infrastructure/content-files/symptom-catalogues/upgrade-rule-set-catalogues.ts";
import { readRecordsOnDisk } from "../infrastructure/discipline-exceptions-folder/version-one-records-on-disk.ts";
import { createNamedConfigurationRunLoader } from "../infrastructure/engines/protocol/checks/load-named-configuration-run.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createImportSpecifierSitesLoader } from "../infrastructure/engines/protocol/syntax/load-import-specifier-sites.ts";
import { LAYERS_OBJECT_FORM } from "../infrastructure/hone-config-file/layers-object-form.ts";
import { settingsListEditor } from "../infrastructure/hone-config-file/settings-list-editor.ts";
import { readSettingsDocument } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createSettingsText } from "../infrastructure/hone-config-file/settings-text.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  mapVersionTwoUpgradeToOutcome,
  mapCarriedToUpgradeOutcome,
} from "../infrastructure/printed-report/upgrade/upgrade-success-text.ts";
import { createVersionOneEslintMeasurement } from "../infrastructure/upgrade/eslint-measurement/version-one-eslint-measurement.ts";
import type { MovedFile } from "../infrastructure/upgrade/rule-set-items/item-moves.ts";
import { createImportsRewriterOf } from "../infrastructure/upgrade/team-layout/imports-rewriter.ts";
import { versionOneTeamLayoutsOf } from "../infrastructure/upgrade/team-layout/version-one-team-layout.ts";
import { readRunSettings } from "../infrastructure/upgrade/version-one-settings/run-settings-reader.ts";
import { readVersionOne } from "../infrastructure/upgrade/version-one-settings/version-one-reading.ts";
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
  createCommandRunFailure,
  type ToolCommand,
} from "./composed-command.ts";
import { runRuleSetItemsUpgrade } from "./rule-set-items-upgrade.ts";
import type { ToolInvocation, ToolPaths, ToolPorts, VersionOneToolPorts } from "./tool-ports.ts";
import {
  createRepositoryLocated,
  createRepositoryStages,
  type VersionTwoRepositoryPorts,
} from "./version-two-repository.ts";
import { createWrittenRepoPathsRefused, type WrittenRepoPathRefused } from "./written-repo-path.ts";

export type UpgradeCommandPorts = VersionOneToolPorts &
  VersionTwoRepositoryPorts &
  Pick<
    ToolPorts,
    | keyof UpgradePorts
    | keyof ToolPaths
    | "createFoundTreeRecordsSourceFactory"
    | "childMeasuredStagesOver"
    | "measurementSessions"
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
    mapLoadFailureToDetail: ports.mapLoadFailureToDetail,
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
        mechanism: "eslint",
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
        mechanism: "walker",
        modules: request.ports.modules,
        path: request.ports.path,
        installRoot: request.located.installRoot,
        moduleExtension: moduleExtensionOf({ moduleUrl: request.command.moduleUrl }),
      },
    }),
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  });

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
    catalogues: () =>
      readShippedCatalogues({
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

const UPGRADE_FILES = {
  settingsFile: SETTINGS_FILE_NAME,
  versionOneProjectionFile: VERSION_ONE_PROJECTION_FILE_NAME,
} as const;

export const createUpgradeFiles = (): Result<UpgradeFiles, WrittenRepoPathRefused> => {
  if (!isEveryValue(UPGRADE_FILES, isRepoPath)) {
    return createWrittenRepoPathsRefused({ texts: UPGRADE_FILES });
  }
  return { outcome: "ok", value: UPGRADE_FILES };
};

export const runMeasuredUpgrade = async <Upgraded>(request: {
  readonly ports: Pick<UpgradeCommandPorts, "measurementSessions">;
  readonly run: () => Promise<Upgraded>;
}): Promise<Upgraded> => {
  try {
    return await request.run();
  } finally {
    request.ports.measurementSessions.close();
  }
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
    const files = createUpgradeFiles();
    if (files.outcome === "failed") {
      return loadFailed({ failure: files.error });
    }
    const input = createUpgradeInput({ ...placed, pointers, ...files.value });
    const upgraded = await runMeasuredUpgrade({ ports, run: () => runUpgrade(input) });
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

type SettingsFormatUpgradePorts = Pick<
  ToolPorts,
  "fileText" | "directory" | "path" | "settingsFormat"
>;

type VersionTwoUpgrade = {
  readonly layers: LayersListUpgrade;
  readonly moved: readonly MovedFile[];
  readonly repoRoot: AbsolutePath;
};

const mapSettingsFaultToFailure = (request: {
  readonly fault: SettingsFileFault;
  readonly path: string;
}): Result<never, CommandFailure> => {
  const { fault, path } = request;
  switch (fault.kind) {
    case "malformed":
      return loadFailed({ failure: { kind: "file-malformed", path, detail: fault.detail } });
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
      return loadFailed({ failure: fault });
    case "layers-object-form":
      return createCommandRunFailure({
        failure: {
          context: "shared",
          failure: { kind: "upgrade-needed", path, outdated: "layers-object-form" },
        },
      });
  }
};

const upgradeLayers = (request: {
  readonly ports: SettingsFormatUpgradePorts;
  readonly repoRoot: AbsolutePath;
}): Result<LayersListUpgrade, CommandFailure> => {
  const { ports, repoRoot } = request;
  const settings = readSettingsDocument({ fileText: ports.fileText, path: ports.path, repoRoot });
  if (settings.outcome === "failed") return loadFailed({ failure: settings.error });
  const upgraded = runLayersListUpgrade({
    document: settings.value.document,
    objectForm: LAYERS_OBJECT_FORM,
    settingsFormat: ports.settingsFormat,
  });
  if (upgraded.outcome === "failed")
    return mapSettingsFaultToFailure({ fault: upgraded.error, path: settings.value.path });
  if (upgraded.value.kind === "unchanged") return upgraded;
  const written = ports.fileText.write({ path: settings.value.path, text: upgraded.value.text });
  return written.outcome === "failed"
    ? loadFailed({
        failure: {
          kind: "file-unwritable",
          path: written.error.path,
          detail: written.error.detail,
        },
      })
    : upgraded;
};

const upgradeRuleSetItems = (request: {
  readonly ports: SettingsFormatUpgradePorts;
  readonly located: RepositoryLocated;
}): Result<readonly MovedFile[], CommandFailure> => {
  const { ports, located } = request;
  const settings = readSettingsDocument({
    fileText: ports.fileText,
    path: ports.path,
    repoRoot: located.repoRoot,
  });
  if (settings.outcome === "failed") return loadFailed({ failure: settings.error });
  const file = ports.settingsFormat.fileOf({ document: settings.value.document });
  if (file.outcome === "failed")
    return mapSettingsFaultToFailure({ fault: file.error, path: settings.value.path });
  const moved = runRuleSetItemsUpgrade({ ports, located, ruleSets: file.value.ruleSets });
  return moved.outcome === "failed" ? loadFailed({ failure: moved.error }) : moved;
};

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
    const layers = upgradeLayers({ ports, repoRoot: located.value.repoRoot });
    if (layers.outcome === "failed") return Promise.resolve(layers);
    const moved = upgradeRuleSetItems({ ports, located: located.value });
    return Promise.resolve(
      moved.outcome === "failed"
        ? moved
        : {
            outcome: "ok",
            value: { layers: layers.value, moved: moved.value, repoRoot: located.value.repoRoot },
          },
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
