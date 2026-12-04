import type { UpgradeArguments } from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import { moduleExtensionOf } from "../application/ports/host/module-extension.ts";
import type { CheckReportPointers } from "../application/ports/upgrade/proof-runs.ts";
import type { UpgradeCarriedOver } from "../application/ports/upgrade/upgrade-carried-over.ts";
import type { MeasureVersionOneProjection } from "../application/ports/upgrade/version-one-measurement.ts";
import type { FoundTreeChanges } from "../application/upgrade/found-tree/found-tree-git.ts";
import { foundTreeRunReachOf } from "../application/upgrade/found-tree/found-tree-reach.ts";
import { createFoundTreeStages } from "../application/upgrade/found-tree/found-tree-stages.ts";
import { upgradeProof } from "../application/upgrade/proof/upgrade-proof.ts";
import type { SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import type { LoadFailure } from "../domain/report/load-failure.ts";
import type { Result } from "../domain/result.ts";
import { parseUpgradeArguments } from "../infrastructure/command-line/arguments/command-arguments.ts";
import { printOutcome } from "../infrastructure/command-line/outcomes/print-outcome.ts";
import { proofRunsOf } from "../infrastructure/command-line/proof-runs.ts";
import { itemTextFrom } from "../infrastructure/content-files/item-folders/item-text.ts";
import { shippedCataloguesOf } from "../infrastructure/content-files/symptom-catalogues/shipped-catalogues.ts";
import { upgradeRuleSetCataloguesOf } from "../infrastructure/content-files/symptom-catalogues/upgrade-rule-set-catalogues.ts";
import { recordsOnDiskOf } from "../infrastructure/discipline-exceptions-folder/version-one-records-on-disk.ts";
import { readRunSettings } from "../infrastructure/disciplines-file/run-settings-reader.ts";
import { versionOneReadOf } from "../infrastructure/disciplines-file/version-one-reading.ts";
import { createNamedConfigurationRunLoader } from "../infrastructure/engines/protocol/checks/load-named-configuration-run.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createImportSpecifierSitesLoader } from "../infrastructure/engines/protocol/syntax/load-import-specifier-sites.ts";
import { excludeEntriesEditor } from "../infrastructure/hone-config-file/exclude-entries-editor.ts";
import { createSettingsText } from "../infrastructure/hone-config-file/settings-text.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  ALREADY_ON_VERSION_TWO,
  upgradeSuccessOutcomeOf,
} from "../infrastructure/printed-report/upgrade/upgrade-success-text.ts";
import { createVersionOneEslintMeasurement } from "../infrastructure/upgrade/eslint-measurement/version-one-eslint-measurement.ts";
import { createImportsRewriterOf } from "../infrastructure/upgrade/team-layout/imports-rewriter.ts";
import { versionOneTeamLayoutsOf } from "../infrastructure/upgrade/team-layout/version-one-team-layout.ts";
import type { FoundTreeReach } from "../operations/upgrade/record-commands.ts";
import {
  type UpgradeInput,
  type UpgradePorts,
  upgradeOf,
} from "../operations/upgrade/run-upgrade-command.ts";
import { checkCommandsOf, createReportPages } from "./check-command.ts";
import { type CommandHandler, loadFailed, type ToolCommand } from "./composed-command.ts";
import type { ToolInvocation, ToolPorts, VersionOneToolPorts } from "./tool-ports.ts";
import {
  repositoryLocatedOf,
  stagesOverRepository,
  type VersionTwoRepositoryPorts,
} from "./version-two-repository.ts";

export type UpgradeCommandPorts = VersionOneToolPorts &
  VersionTwoRepositoryPorts &
  Pick<ToolPorts, keyof UpgradePorts | "foundTreeRecordsSourceOf" | "childMeasuredStagesOver">;

type Placed = {
  readonly ports: UpgradeCommandPorts;
  readonly command: ToolInvocation;
  readonly located: RepositoryLocated;
};

type Upgraded = { readonly located: RepositoryLocated; readonly carried: UpgradeCarriedOver };

export const createFoundTreeReach = (request: Placed & FoundTreeChanges): FoundTreeReach => {
  const { ports, command, located, written, removed } = request;
  const found = foundTreeRunReachOf({
    written,
    removed,
    recordsSourceOf: ports.recordsSourceOf,
    foundTreeRecordsSourceOf: ports.foundTreeRecordsSourceOf,
    loadFailureDetail: ports.loadFailureDetail,
    command: ports,
  });
  const sourceFor = ({ catalogue }: { readonly catalogue: SymptomCatalogue }) =>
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
      ...stagesOverRepository({
        ports: {
          ...ports,
          stagesOver: ports.childMeasuredStagesOver,
          git: { ...ports.git, trackedPaths: found.git.trackedPaths },
        },
        moduleUrl: command.moduleUrl,
        located,
      }),
      ...createFoundTreeStages({ sourceFor, recordsReader: ports.recordsReader }),
    },
    recordsSourceFor: sourceFor,
  };
};

export const createUpgradeReportPointers = (
  request: Placed,
): Result<CheckReportPointers, LoadFailure> => {
  const { ports, command, located } = request;
  const commands = checkCommandsOf({
    path: ports.path,
    moduleUrl: command.moduleUrl,
    repoRoot: located.repoRoot,
    arguments: { baseRevision: undefined, forfeiture: undefined },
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

const upgradeInputOf = (
  request: Placed & { readonly pointers: CheckReportPointers },
): UpgradeInput => {
  const { ports, command, located } = request;
  const { fileText, path } = ports;
  const moduleExtension = moduleExtensionOf({ moduleUrl: command.moduleUrl });
  return {
    command: { ...ports, moduleUrl: command.moduleUrl },
    ports,
    measureVersionOne: createUpgradeMeasurement(request),
    located,
    runSettingsOf: ({ repoRoot }) => readRunSettings({ fileText, path, repoRoot }),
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
    recordsOnDiskOf: ({ repoRoot }) =>
      recordsOnDiskOf({ repoRoot, fileText, directory: ports.directory }),
    versionOneReadOf: (read) => versionOneReadOf({ ...read, fileText, path }),
    proofRunsOf,
    proofOf: upgradeProof,
    foundTreeReach: (changes) => createFoundTreeReach({ ...request, ...changes }),
    settingsText: createSettingsText({ fileText, path, repoRoot: located.repoRoot }),
    excludeEntriesEditor,
    pointers: request.pointers,
  };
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
    const upgraded = await upgradeOf(upgradeInputOf({ ...placed, pointers: pointers.value }));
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
    upgradeSuccessOutcomeOf({
      carried: produced.carried,
      repoRoot: produced.located.repoRoot,
      path: ports.path,
    }),
};

export const alreadyUpgradedCommand: CommandHandler = (command) => {
  printOutcome({ process: command.process, outcome: ALREADY_ON_VERSION_TWO });
  return Promise.resolve();
};
