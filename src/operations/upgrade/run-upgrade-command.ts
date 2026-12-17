import type { RepositoryLocated } from "../../application/ports/command/repository-located.ts";
import type { DirectoryPort } from "../../application/ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../../application/ports/file-system/directory-removal-port.ts";
import type { EntryKindPort } from "../../application/ports/file-system/entry-kind-port.ts";
import type { FileCreationPort } from "../../application/ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import { moduleExtensionOf } from "../../application/ports/host/module-extension.ts";
import type { RecordsEditor } from "../../application/ports/records/records-editor.ts";
import type { RecordsReader } from "../../application/ports/records/records-reader.ts";
import type {
  RecordsOnDiskOf,
  VersionOneRead,
  VersionOneReadOf,
} from "../../application/ports/records/version-one-reading.ts";
import type { LoadFailureDetail } from "../../application/ports/report/load-failure-detail.ts";
import type { RunSettingsOf } from "../../application/ports/selection/selection-repository.ts";
import type { ExcludeEntriesEditor } from "../../application/ports/settings/exclude-entries-editor.ts";
import type { SettingsText } from "../../application/ports/settings/settings-text.ts";
import type { ProofEffects } from "../../application/ports/upgrade/proof-effect.ts";
import type {
  ProofCarriedOver,
  ProofRefusal,
} from "../../application/ports/upgrade/proof-outcome.ts";
import type {
  CheckReportPointers,
  ProofRunsOf,
  ProofWritten,
} from "../../application/ports/upgrade/proof-runs.ts";
import type { RecordCommands } from "../../application/ports/upgrade/record-commands.ts";
import type { UpgradeCarriedOver } from "../../application/ports/upgrade/upgrade-carried-over.ts";
import type { UpgradeStop } from "../../application/ports/upgrade/upgrade-stop.ts";
import type { MeasureVersionOneProjection } from "../../application/ports/upgrade/version-one-measurement.ts";
import type { VersionOneProjectionPortOf } from "../../application/ports/upgrade/version-one-projection-port.ts";
import type {
  ImportsRewrittenOf,
  ImportsRewriterOf,
  CreateItemFileTexts,
  TeamRuleSetsRequest,
  VersionOneTeamLayoutsOf,
} from "../../application/ports/upgrade/version-one-team-layout.ts";
import type { VersionOneCommandPorts } from "../../application/ports/version-one-command-request.ts";
import type { VersionTwoRun } from "../../application/run/version-two-run.ts";
import {
  type PlannedProjectionPorts,
  createPlannedProjection,
} from "../../application/upgrade/command/planned-projection.ts";
import { versionOneProjectionsOfRepository } from "../../application/upgrade/command/version-one-projections.ts";
import type { FoundTreeChanges } from "../../application/upgrade/found-tree/found-tree-git.ts";
import { versionOneMentionsOf } from "../../application/upgrade/mentions/version-one-mentions.ts";
import type { VersionOneImportsMapping } from "../../application/upgrade/patching/projection-patching.ts";
import { proofEffectsOver } from "../../application/upgrade/proof-writes/applied-effects.ts";
import type { ProofQueries } from "../../application/upgrade/proof-writes/proof-writes.ts";
import {
  createRecordedFileText,
  type RecordedFileText,
} from "../../application/upgrade/proof-writes/recorded-file-text.ts";
import type { ProjectionFilesOf } from "../../application/upgrade/proof/upgrade-plan.ts";
import type {
  RuleSetLayoutRemoval,
  UpgradeProofRequest,
} from "../../application/upgrade/proof/upgrade-proof.ts";
import type { VersionOneProjectionsOf } from "../../application/upgrade/proof/version-one-projections-reading.ts";
import { createAnsweringOracle } from "../../application/upgrade/record-answers/answering-oracle.ts";
import {
  createUpgradeBefore,
  type UpgradeBefore,
} from "../../application/upgrade/record-answers/upgrade-before.ts";
import type { VersionOneCheckInput } from "../../application/upgrade/record-answers/version-one-check-input.ts";
import {
  type TeamLayoutPlan,
  teamLayoutPlanOf,
} from "../../application/upgrade/team-layout/team-layout-plan.ts";
import { provenWithTeamLayout } from "../../application/upgrade/team-layout/team-layout-proof.ts";
import { listCheckAddresses } from "../../domain/language-layer/rule-content.ts";
import type { RecordKind } from "../../domain/language-layer/symptom-catalogue.ts";
import {
  createUpgradeContent,
  type UpgradeContent,
} from "../../domain/records/upgrade/upgrade-content.ts";
import type { UpgradeCatalogue } from "../../domain/records/upgrade/version-one-clauses.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { createRuleSetFacts } from "../../domain/rule-set/rule-set-facts.ts";
import {
  createRecordCommands,
  type FoundTreeReach,
  type RecordCommandsRequest,
  runOverFoundTree,
} from "./record-commands.ts";

export type UpgradePorts = PlannedProjectionPorts & {
  readonly directory: DirectoryPort;
  readonly fileCreation: FileCreationPort;
  readonly fileRemoval: FileRemovalPort;
  readonly directoryRemoval: DirectoryRemovalPort;
  readonly entryKind: EntryKindPort;
  readonly loadFailureDetail: LoadFailureDetail;
  readonly versionOneProjectionOf: VersionOneProjectionPortOf;
  readonly recordsReader: RecordsReader;
  readonly recordsEditor: RecordsEditor;
};

export type UpgradeInput = {
  readonly command: Omit<VersionOneCommandPorts, "shownPathOfRepository">;
  readonly ports: UpgradePorts;
  readonly measureVersionOne: MeasureVersionOneProjection;
  readonly located: RepositoryLocated;
  readonly runSettingsOf: RunSettingsOf;
  readonly catalogues: () => Result<readonly UpgradeCatalogue[], LoadFailure>;
  readonly externalCataloguesOf: (
    request: TeamRuleSetsRequest,
  ) => Result<readonly UpgradeCatalogue[], LoadFailure>;
  readonly versionOneTeamLayoutsOf: VersionOneTeamLayoutsOf;
  readonly createItemFileTexts: CreateItemFileTexts;
  readonly importsRewriterOf: ImportsRewriterOf;
  readonly recordsOnDiskOf: RecordsOnDiskOf;
  readonly versionOneReadOf: VersionOneReadOf;
  readonly proofRunsOf: ProofRunsOf;
  readonly proofOf: (
    request: UpgradeProofRequest,
  ) => Promise<Result<ProofCarriedOver, ProofRefusal>>;
  readonly foundTreeReach: (request: FoundTreeChanges) => FoundTreeReach;
  readonly settingsText: SettingsText;
  readonly excludeEntriesEditor: ExcludeEntriesEditor;
  readonly pointers: CheckReportPointers;
  readonly settingsFile: RepoPath;
  readonly versionOneProjectionFile: RepoPath;
  readonly recordsFolder: RepoPath;
};

type Prepared = {
  readonly check: VersionOneCheckInput;
  readonly read: VersionOneRead;
  readonly catalogues: readonly UpgradeCatalogue[];
  readonly trackedPaths: readonly RepoPath[];
};

const listToolRecordKinds = (request: Pick<Prepared, "catalogues">): readonly RecordKind[] =>
  request.catalogues.flatMap(({ ruleSet, catalogue }) =>
    createRuleSetFacts({ ruleSet }).sharedRecordKinds === "gives" ? catalogue.recordKinds : [],
  );

const stoppedByLoad = (request: { readonly failure: LoadFailure }): Result<never, UpgradeStop> => ({
  outcome: "failed",
  error: { stopped: "load-failed", failure: request.failure },
});

const createCheckRequest = (request: UpgradeInput): Result<VersionOneCheckInput, LoadFailure> => {
  const { command } = request;
  const { repoRoot, installRoot } = request.located;
  const { fileText, path } = command;
  const moduleExtension = moduleExtensionOf({ moduleUrl: command.moduleUrl });
  const configured = request.runSettingsOf({ repoRoot });
  if (configured.outcome === "failed") {
    return configured;
  }
  return {
    outcome: "ok",
    value: {
      repoRoot,
      installRoot,
      moduleExtension,
      assessment: configured.value.assessment,
      fileText,
      modules: command.modules,
      path,
      git: command.git,
      selectionRepository: command.selectionRepositoryOf({
        repoRoot,
        installRoot,
        moduleExtension,
        fileText,
        path,
      }),
      exceptionRepository: command.exceptionRepositoryOf({ repoRoot }),
      exceptionEntryParser: command.exceptionEntryParser,
    },
  };
};

const preparedOf = (request: UpgradeInput): Result<Prepared, UpgradeStop> => {
  const { command, located } = request;
  const check = createCheckRequest(request);
  if (check.outcome === "failed") {
    return stoppedByLoad({ failure: check.error });
  }
  const tracked = command.git.trackedPaths({ repoRoot: located.repoRoot });
  if (tracked.outcome === "failed") {
    return stoppedByLoad({
      failure: { kind: "git-failed", detail: `${tracked.error.command}: ${tracked.error.detail}` },
    });
  }
  const catalogues = request.catalogues();
  if (catalogues.outcome === "failed") {
    return stoppedByLoad({ failure: catalogues.error });
  }
  const recordsOnDisk = request.recordsOnDiskOf({ repoRoot: located.repoRoot });
  if (recordsOnDisk.outcome === "failed") {
    return stoppedByLoad({ failure: recordsOnDisk.error });
  }
  const read = request.versionOneReadOf({
    recordsOnDisk: recordsOnDisk.value,
    repoRoot: located.repoRoot,
    selectionRepository: check.value.selectionRepository,
    exceptionRepository: check.value.exceptionRepository,
  });
  if (read.outcome === "failed") {
    return { outcome: "failed", error: { stopped: "refused", failure: read.error } };
  }
  return {
    outcome: "ok",
    value: {
      check: check.value,
      read: read.value,
      catalogues: catalogues.value,
      trackedPaths: tracked.value,
    },
  };
};

const proofQueriesOf = (request: UpgradeInput): ProofQueries => ({
  fileText: request.command.fileText,
  entryKind: request.ports.entryKind,
  path: request.command.path,
});

const proofEffectsOf = (request: UpgradeInput): ProofEffects =>
  proofEffectsOver({
    fileText: request.command.fileText,
    fileCreation: request.ports.fileCreation,
    fileRemoval: request.ports.fileRemoval,
    directory: request.ports.directory,
    directoryRemoval: request.ports.directoryRemoval,
  });

const projectionFilesFor = (request: UpgradeInput): ProjectionFilesOf =>
  createPlannedProjection({
    command: request.command,
    repoRoot: request.located.repoRoot,
    installRoot: request.located.installRoot,
    directory: request.ports.directory,
    recordsReader: request.ports.recordsReader,
    boundCatalogueOf: request.ports.boundCatalogueOf,
    settingsFormat: request.ports.settingsFormat,
    settingsSourcesOf: request.ports.settingsSourcesOf,
    checkPieceSourceOf: request.ports.checkPieceSourceOf,
    namedEngine: request.ports.namedEngine,
  });

const runFoundTreeVersionTwo = async (request: {
  readonly reach: RecordCommandsRequest["reach"];
  readonly proofWritten: ProofWritten;
}): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const { stages } = request.reach(request.proofWritten);
  return runOverFoundTree({ stages, measuring: "when-debt-held" });
};

const createReachOverLayout =
  (
    request: Pick<UpgradeInput, "foundTreeReach"> & {
      readonly layout: Pick<TeamLayoutPlan, "files" | "removed">;
    },
  ): RecordCommandsRequest["reach"] =>
  ({ written }) =>
    request.foundTreeReach({
      written: [...request.layout.files.map(({ file }) => file), ...written],
      removed: request.layout.removed,
    });

const createUpgradeRecordCommands = (
  request: Pick<
    UpgradeInput,
    | "located"
    | "ports"
    | "pointers"
    | "settingsText"
    | "excludeEntriesEditor"
    | "settingsFile"
    | "recordsFolder"
  > &
    Pick<RecordCommandsRequest, "reach">,
): RecordCommands =>
  createRecordCommands({
    reach: request.reach,
    repoRoot: request.located.repoRoot,
    recordsFolder: request.recordsFolder,
    recordsReader: request.ports.recordsReader,
    recordsEditor: request.ports.recordsEditor,
    settingsText: request.settingsText,
    settingsFile: request.settingsFile,
    excludeEntriesEditor: request.excludeEntriesEditor,
    projectCommand: request.pointers.projectCommand,
  });

type PreparedInput = Pick<UpgradeInput, "command" | "ports" | "located"> & {
  readonly prepared: Prepared;
  readonly upgradeContent: UpgradeContent;
};

type VersionOneBeforeRequest = PreparedInput &
  Pick<UpgradeInput, "measureVersionOne" | "versionOneProjectionFile"> & {
    readonly projectionFileText: FileTextPort;
  };

export const createUpgradeBeforeInput = (
  request: VersionOneBeforeRequest,
): Parameters<typeof createUpgradeBefore>[0] => {
  const { ports, command, located, prepared, upgradeContent } = request;
  const at = {
    fileText: command.fileText,
    fileRemoval: ports.fileRemoval,
    directory: ports.directory,
    path: command.path,
    repoRoot: located.repoRoot,
    installRoot: located.installRoot,
    moduleExtension: prepared.check.moduleExtension,
    toolRecordKinds: listToolRecordKinds(upgradeContent),
  };
  return {
    measureVersionOne: request.measureVersionOne,
    engine: ports.namedEngine,
    check: prepared.check,
    selection: prepared.read.reading.selection,
    upgradeContent,
    sources: ports.settingsSourcesOf(at),
    readPiece: ports.checkPieceSourceOf(at),
    projection: ports.versionOneProjectionOf({
      ...at,
      fileText: request.projectionFileText,
      modules: command.modules,
    }),
    loadFailureDetail: ports.loadFailureDetail,
    projectionFile: request.versionOneProjectionFile,
  };
};

const createVersionOneBefore = (request: VersionOneBeforeRequest): UpgradeBefore =>
  createUpgradeBefore(createUpgradeBeforeInput(request));

const createVersionOneProjections = (
  request: PreparedInput & {
    readonly before: Pick<UpgradeBefore, "prepareProjections">;
    readonly writes: RecordedFileText["writes"];
  },
): VersionOneProjectionsOf => {
  const { ports, command, located, prepared } = request;
  return versionOneProjectionsOfRepository({
    writes: request.writes,
    project: () =>
      request.before.prepareProjections(prepared.read.reading.heads.map(({ record }) => record)),
    loadFailureDetail: ports.loadFailureDetail,
    fileText: command.fileText,
    path: command.path,
    repoRoot: located.repoRoot,
    trackedPaths: prepared.trackedPaths,
  });
};

const createVersionOneImportsMapping = (
  request: PreparedInput & { readonly before: Pick<UpgradeBefore, "mapProjectionImports"> },
): VersionOneImportsMapping => {
  const records = request.prepared.read.reading.heads.map(({ record }) => record);
  return async ({ file, text }) => {
    const mapped = await request.before.mapProjectionImports({ records, file, text });
    return mapped.outcome === "failed"
      ? {
          outcome: "failed",
          error: { detail: request.ports.loadFailureDetail({ failure: mapped.error }) },
        }
      : mapped;
  };
};

const createProofRequest = (
  request: UpgradeInput & {
    readonly prepared: Prepared;
    readonly upgradeContent: UpgradeContent;
    readonly ruleSetLayout: RuleSetLayoutRemoval;
    readonly layoutFiles: TeamLayoutPlan["files"];
  },
): UpgradeProofRequest => {
  const { ports, command, located, prepared, upgradeContent, ruleSetLayout, layoutFiles } = request;
  const reach = createReachOverLayout({
    foundTreeReach: request.foundTreeReach,
    layout: { files: layoutFiles, removed: ruleSetLayout.removed },
  });
  const recorded = createRecordedFileText({ fileText: command.fileText });
  const before = createVersionOneBefore({ ...request, projectionFileText: recorded.fileText });
  return {
    queries: proofQueriesOf(request),
    effects: proofEffectsOf(request),
    oracle: createAnsweringOracle({
      enginePass: before.enginePass,
      upgradeContent,
    }),
    runs: request.proofRunsOf({
      versionOne: before.report,
      versionTwo: (proofWritten) => runFoundTreeVersionTwo({ reach, proofWritten }),
      pointers: request.pointers,
    }),
    recordCommands: createUpgradeRecordCommands({ ...request, reach }),
    reading: prepared.read.reading,
    versionOneFiles: prepared.read.versionOneFiles,
    ruleSetLayout,
    upgradeContent,
    repoRoot: located.repoRoot,
    trackedPaths: prepared.trackedPaths,
    projectionFilesOf: projectionFilesFor(request),
    settingsFormat: ports.settingsFormat,
    settingsFile: request.settingsFile,
    recordsFolder: request.recordsFolder,
    versionOneProjectionsOf: createVersionOneProjections({
      ...request,
      before,
      writes: recorded.writes,
    }),
    mapVersionOneImports: createVersionOneImportsMapping({ ...request, before }),
  };
};

const withMentions = (request: {
  readonly input: UpgradeInput;
  readonly prepared: Prepared;
  readonly carried: ProofCarriedOver;
}): UpgradeCarriedOver => ({
  ...request.carried,
  ...versionOneMentionsOf({
    tracked: request.prepared.trackedPaths,
    removed: request.carried.removed.files,
    repoRoot: request.input.located.repoRoot,
    fileText: request.input.command.fileText,
    path: request.input.command.path,
  }),
});

const IMPORTS_KEPT: ImportsRewrittenOf = ({ text }) => ({ outcome: "ok", value: text });

const createTeamLayoutPlan = async (
  request: UpgradeInput & { readonly prepared: Prepared },
): Promise<Result<TeamLayoutPlan, UpgradeStop>> => {
  const layouts = request.versionOneTeamLayoutsOf({
    selection: request.prepared.read.reading.selection,
    toolRecordKinds: listToolRecordKinds(request.prepared),
  });
  if (layouts.outcome === "failed") {
    return stoppedByLoad({ failure: layouts.error });
  }
  const importsRewrittenOf: Result<ImportsRewrittenOf, LoadFailure> = layouts.value.some(
    ({ clauses }) => clauses.some(({ pieces }) => pieces.length > 0),
  )
    ? await request.importsRewriterOf()
    : { outcome: "ok", value: IMPORTS_KEPT };
  if (importsRewrittenOf.outcome === "failed") {
    return stoppedByLoad({ failure: importsRewrittenOf.error });
  }
  const plan = teamLayoutPlanOf({
    layouts: layouts.value,
    toolChecks: listCheckAddresses({
      catalogues: request.prepared.catalogues.filter(
        ({ ruleSet }) => createRuleSetFacts({ ruleSet }).checks === "built-in",
      ),
    }),
    createItemFileTexts: request.createItemFileTexts,
    importsRewrittenOf: importsRewrittenOf.value,
  });
  return plan.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          stopped: "refused",
          failure: {
            kind: "plan-refused",
            refusal: plan.error,
            unrestored: [],
            removedByVersionOne: [],
          },
        },
      }
    : plan;
};

export const runUpgrade = async (
  request: UpgradeInput,
): Promise<Result<UpgradeCarriedOver, UpgradeStop>> => {
  const prepared = preparedOf(request);
  if (prepared.outcome === "failed") {
    return prepared;
  }
  const plan = await createTeamLayoutPlan({ ...request, prepared: prepared.value });
  if (plan.outcome === "failed") {
    return plan;
  }
  const { selection } = prepared.value.read.reading;
  const carried = await provenWithTeamLayout({
    queries: proofQueriesOf(request),
    effects: proofEffectsOf(request),
    repoRoot: request.located.repoRoot,
    plan: plan.value,
    cataloguesAfterWriting: () => {
      const external = request.externalCataloguesOf({
        selection,
        toolRecordKinds: listToolRecordKinds(prepared.value),
      });
      return external.outcome === "failed"
        ? external
        : { outcome: "ok", value: [...prepared.value.catalogues, ...external.value] };
    },
    proofOf: (catalogues) =>
      request.proofOf(
        createProofRequest({
          ...request,
          prepared: prepared.value,
          upgradeContent: createUpgradeContent({ catalogues }),
          ruleSetLayout: { removed: plan.value.removed, folders: plan.value.folders },
          layoutFiles: plan.value.files,
        }),
      ),
  });
  return carried.outcome === "failed"
    ? carried
    : {
        outcome: "ok",
        value: withMentions({ input: request, prepared: prepared.value, carried: carried.value }),
      };
};
