import type {
  AuthoriseIntent,
  AuthoriseOutcome,
  AuthoriseRequest,
} from "../application/ports/authorising.ts";
import type {
  AuthoriseArguments,
  BaseOptions,
  ProjectArguments,
  PruneDebtArguments,
  RecordDebtArguments,
  SplitRecordsArguments,
} from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import type { RecordsSplit } from "../application/ports/records/exception-repository.ts";
import { mapAuthoriseOutcomeToRecordsChange } from "../application/records/authorise-records-change.ts";
import type { IncreasedTotal } from "../domain/records/answering/check-totals.ts";
import type { DebtOutcome } from "../domain/records/debt/debt-effects.ts";
import {
  mapPruneOutcomeToRecordsChange,
  mapRecordedDebtToRecordsChange,
} from "../domain/records/debt/records-change.ts";
import type { RecountedDebt, UnraisedDebt } from "../domain/records/debt/recounted-debt.ts";
import type { RecordRepointing } from "../domain/records/hone-records/records-edit.ts";
import type { LoadFailure } from "../domain/report/load-failure.ts";
import type { ResolvedBase } from "../domain/repository/resolved-base.ts";
import type { Result } from "../domain/result.ts";
import { ownedNameText } from "../domain/rule-set/rule-set-identity.ts";
import type { ProjectionStep } from "../domain/runner/projection-step.ts";
import type { ProjectionWrite } from "../domain/runner/runner-result-types.ts";
import {
  SETTINGS_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../domain/settings/settings-file.ts";
import { authoriseRequestOf } from "../infrastructure/command-line/arguments/authorise-options.ts";
import {
  parseAuthoriseArguments,
  parseProjectArguments,
  parsePruneDebtArguments,
  parseRecordDebtArguments,
  parseSplitRecordsArguments,
} from "../infrastructure/command-line/arguments/command-arguments.ts";
import {
  createRemedyLocation,
  createRepositoryCommand,
  createUpgradeRemedy,
} from "../infrastructure/command-line/arguments/tool-invocations.ts";
import { projectCommandOutcome } from "../infrastructure/command-line/outcomes/command-outcome.ts";
import {
  mapRecordCommandToOutcome,
  mapSettingsFileWriteToOutcome,
  splitRecordsCommandOutcome,
} from "../infrastructure/command-line/outcomes/record-command-outcomes.ts";
import { settingsListEditor } from "../infrastructure/hone-config-file/settings-list-editor.ts";
import { createSettingsText } from "../infrastructure/hone-config-file/settings-text.ts";
import { createRecordsStore } from "../infrastructure/hone-records-folder/writing/records-store.ts";
import { mapEntryToInstallRoot } from "../infrastructure/node/modules/install-root.ts";
import { mapResolvedBaseToLines } from "../infrastructure/printed-report/base-lines.ts";
import { repoRootOf } from "../infrastructure/printed-report/check-locations.ts";
import {
  mapAuthoriseOutcomeToLines,
  debtOutcomeLine,
  movedRecordLine,
  prunedDebtLine,
  prunedRecordLine,
  mapIncreasedToRecordDebtLine,
  mapRecountedToLine,
  mapUnraisedToLine,
} from "../infrastructure/printed-report/records/record-command-lines.ts";
import { mapRemovedExcludeToLine } from "../infrastructure/printed-report/settings/exclude-lines.ts";
import { mapRemovedFixtureToLine } from "../infrastructure/printed-report/settings/fixture-lines.ts";
import { projectAfterRecords } from "../operations/project/project-after-records.ts";
import { versionTwoProjectedOf } from "../operations/project/version-two-project-command.ts";
import {
  type PrunedDebtRun,
  type VersionTwoRecordInput,
  runVersionTwoAuthorise,
  runVersionTwoPruneDebt,
  runVersionTwoRecordDebt,
} from "../operations/version-two-record-commands.ts";
import { createRequestedBase } from "./base-request.ts";
import {
  loadFailed,
  loadResultOf,
  createCommandRunFailure,
  type ToolCommand,
} from "./composed-command.ts";
import { withShownPaths } from "./shown-command-paths.ts";
import type { ToolInvocation, ToolPorts } from "./tool-ports.ts";
import {
  repoRootOf as resolvedRepoRootOf,
  createRepositoryLocated,
  createRepositoryStages,
  type VersionTwoRepositoryPorts,
} from "./version-two-repository.ts";
import { createWrittenRepoPath } from "./written-repo-path.ts";

export type VersionTwoRecordPorts = VersionTwoRepositoryPorts &
  Pick<ToolPorts, "fileRemoval" | "recordsFolder" | "recordsReader" | "recordsEditor">;

type AuthoriseParsed = {
  readonly repo: string;
  readonly intent: AuthoriseIntent;
  readonly authorising: AuthoriseRequest;
};

type RecordedDebt = {
  readonly outcomes: readonly DebtOutcome[];
  readonly moved: readonly RecordRepointing[];
  readonly recounted: readonly RecountedDebt[];
  readonly unraised: readonly UnraisedDebt[];
  readonly increased: readonly IncreasedTotal[];
  readonly projectCommand: string;
  readonly projection: ProjectionStep;
  readonly base: ResolvedBase;
};

type PrunedAndProjected = PrunedDebtRun & {
  readonly projectCommand: string;
  readonly projection: ProjectionStep;
};

type AuthorisedAndProjected = {
  readonly authorised: AuthoriseOutcome;
  readonly projectCommand: string;
  readonly projection: ProjectionStep;
};

const mapCommandToUpgradeRemedy = (request: {
  readonly command: ToolInvocation;
  readonly ports: Pick<ToolPorts, "path">;
}): string | undefined =>
  createUpgradeRemedy({
    path: request.ports.path,
    invocation: request.command.remedyInvocation,
    arguments: request.command.process.arguments,
  });

const createRecordInput = (request: {
  readonly ports: VersionTwoRecordPorts;
  readonly command: ToolInvocation;
  readonly located: RepositoryLocated;
  readonly options: BaseOptions;
}): VersionTwoRecordInput => {
  const { ports, located } = request;
  const { fileText, path, git } = ports;
  return {
    stages: createRepositoryStages({ ports, moduleUrl: request.command.moduleUrl, located }),
    repoRoot: located.repoRoot,
    requested: createRequestedBase({ options: request.options, fallback: { kind: "none" } }),
    recordsSourceFor: ({ content }) =>
      ports.recordsSourceOf({
        fileText,
        git,
        gitTree: ports.gitTree,
        directory: ports.directory,
        path,
        repoRoot: located.repoRoot,
        installRoot: located.installRoot,
        content,
      }),
    recordsStoreOf: ({ repoRoot }) =>
      createRecordsStore({
        fileText,
        path,
        removal: ports.fileRemoval,
        directory: ports.directory,
        repoRoot,
      }),
    recordsFolder: ports.recordsFolder,
    recordsReader: ports.recordsReader,
    recordsEditor: ports.recordsEditor,
  };
};

const parseAuthorise = (request: {
  readonly arguments: readonly string[];
}): Result<AuthoriseParsed, LoadFailure> => {
  const parsed = parseAuthoriseArguments(request);
  if (parsed.outcome === "failed") {
    return parsed;
  }
  const authorising = authoriseRequestOf({ values: parsed.value.values });
  return authorising.outcome === "failed"
    ? authorising
    : {
        outcome: "ok",
        value: {
          repo: parsed.value.repo,
          intent: parsed.value.intent,
          authorising: authorising.value,
        },
      };
};

export const SPLIT_RECORDS: ToolCommand<
  SplitRecordsArguments,
  RecordsSplit,
  Pick<ToolPorts, "path" | "fileText" | "exceptionRepositoryOf">
> = {
  parse: parseSplitRecordsArguments,
  run: ({ command, ports, parsed }) => {
    const { path, fileText } = ports;
    const repoRoot = repoRootOf({ path, fileText, repo: parsed.repo });
    if (repoRoot.outcome === "failed") {
      return Promise.resolve(loadFailed({ failure: repoRoot.error }));
    }
    return Promise.resolve(
      loadResultOf({
        result: withShownPaths({
          path,
          fileText,
          repoRoot: repoRoot.value,
          installRoot: mapEntryToInstallRoot({
            path,
            moduleUrl: command.moduleUrl,
            entry: "command",
          }),
          run: ports.exceptionRepositoryOf({ repoRoot: repoRoot.value }).moveToSplitLayout(),
        }),
      }),
    );
  },
  print: ({ produced }) =>
    splitRecordsCommandOutcome({ result: { outcome: "ok", value: produced } }),
};

export const VERSION_TWO_NEEDED: ToolCommand<
  AuthoriseArguments,
  never,
  Pick<ToolPorts, "path" | "fileText">
> = {
  parse: parseAuthoriseArguments,
  run: ({ ports, parsed }) => {
    const repoRoot = resolvedRepoRootOf({ path: ports.path, repo: parsed.repo });
    if (repoRoot.outcome === "failed") {
      return Promise.resolve(loadFailed({ failure: repoRoot.error }));
    }
    const versionOnePresent =
      ports.fileText.exists({
        path: ports.path.join({ segments: [repoRoot.value, VERSION_ONE_SETTINGS_FILE_NAME] }),
      }) === "present";
    return Promise.resolve(
      createCommandRunFailure({
        failure: versionOnePresent
          ? {
              context: "shared",
              failure: {
                kind: "upgrade-needed",
                path: VERSION_ONE_SETTINGS_FILE_NAME,
                outdated: "version-one-file",
              },
            }
          : { context: "shared", failure: { kind: "config-absent", repo: repoRoot.value } },
      }),
    );
  },
  print: ({ produced }) => produced,
};

export const VERSION_TWO_PROJECT: ToolCommand<
  ProjectArguments,
  readonly ProjectionWrite[],
  VersionTwoRepositoryPorts & Pick<ToolPorts, "fileRemoval">
> = {
  parse: parseProjectArguments,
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
    const projected = await versionTwoProjectedOf({
      stages: createRepositoryStages({
        ports,
        moduleUrl: command.moduleUrl,
        located: located.value,
      }),
      fileRemoval: ports.fileRemoval,
      fileText: ports.fileText,
      path: ports.path,
      repoRoot: located.value.repoRoot,
    });
    return projected.outcome === "failed"
      ? createCommandRunFailure({ failure: projected.error })
      : projected;
  },
  print: ({ produced }) => projectCommandOutcome({ result: { outcome: "ok", value: produced } }),
};

export const VERSION_TWO_RECORD_DEBT: ToolCommand<
  RecordDebtArguments,
  RecordedDebt,
  VersionTwoRecordPorts
> = {
  parse: parseRecordDebtArguments,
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
    const projectCommand = createRepositoryCommand({
      ...createRemedyLocation({
        path: ports.path,
        repo: parsed.repo,
        invocation: command.remedyInvocation,
      }),
      subcommand: "project",
    });
    const input = createRecordInput({
      ports,
      command,
      located: located.value,
      options: parsed,
    });
    const recorded = await runVersionTwoRecordDebt({
      ...input,
      leave: parsed.leave,
      projectCommand,
    });
    if (recorded.outcome === "failed") {
      return createCommandRunFailure({ failure: recorded.error });
    }
    const projection = await projectAfterRecords({
      stages: input.stages,
      fileText: ports.fileText,
      fileRemoval: ports.fileRemoval,
      path: ports.path,
      repoRoot: input.repoRoot,
      change: mapRecordedDebtToRecordsChange(recorded.value),
    });
    return {
      outcome: "ok",
      value: {
        outcomes: recorded.value.outcomes,
        moved: recorded.value.moved,
        recounted: recorded.value.recounted,
        unraised: recorded.value.unraised,
        increased: recorded.value.increased,
        base: recorded.value.base,
        projectCommand,
        projection,
      },
    };
  },
  print: ({ command, ports, produced }) =>
    mapRecordCommandToOutcome({
      lines: [
        ...mapResolvedBaseToLines(produced),
        ...produced.moved.map((moved) => movedRecordLine({ moved })),
        ...produced.outcomes.map((outcome) => debtOutcomeLine({ outcome })),
        ...produced.recounted.map((debt) => mapRecountedToLine({ recounted: debt })),
        ...produced.unraised.map((debt) => mapUnraisedToLine({ unraised: debt })),
        ...produced.increased.map((increased) => mapIncreasedToRecordDebtLine({ increased })),
      ],
      projection: produced.projection,
      projectCommand: produced.projectCommand,
      upgradeCommand: mapCommandToUpgradeRemedy({ command, ports }),
    }),
};

export const VERSION_TWO_PRUNE_DEBT: ToolCommand<
  PruneDebtArguments,
  PrunedAndProjected,
  VersionTwoRecordPorts
> = {
  parse: parsePruneDebtArguments,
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
    const settingsFile = createWrittenRepoPath(SETTINGS_FILE_NAME);
    if (settingsFile.outcome === "failed") {
      return loadFailed({ failure: settingsFile.error });
    }
    const input = createRecordInput({
      ports,
      command,
      located: located.value,
      options: parsed,
    });
    const projectCommand = createRepositoryCommand({
      ...createRemedyLocation({
        path: ports.path,
        repo: parsed.repo,
        invocation: command.remedyInvocation,
      }),
      subcommand: "project",
    });
    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: parsed.forfeiture,
      projectCommand,
      settingsText: createSettingsText({
        fileText: ports.fileText,
        path: ports.path,
        repoRoot: located.value.repoRoot,
        settingsFile: settingsFile.value,
      }),
      settingsListEditor,
    });
    if (pruned.outcome === "failed") {
      return createCommandRunFailure({ failure: pruned.error });
    }
    const projection = await projectAfterRecords({
      stages: input.stages,
      fileText: ports.fileText,
      fileRemoval: ports.fileRemoval,
      path: ports.path,
      repoRoot: input.repoRoot,
      change: mapPruneOutcomeToRecordsChange(pruned.value),
    });
    return { outcome: "ok", value: { ...pruned.value, projectCommand, projection } };
  },
  print: ({ command, ports, produced }) =>
    mapSettingsFileWriteToOutcome({
      outcome: mapRecordCommandToOutcome({
        lines: [
          ...mapResolvedBaseToLines(produced),
          ...produced.debts.removed.map((debt) => prunedDebtLine({ pruned: debt })),
          ...produced.records.map((stale) => prunedRecordLine({ stale })),
          ...produced.debts.recounted.map((debt) => mapRecountedToLine({ recounted: debt })),
          ...produced.debts.unraised.map((debt) => mapUnraisedToLine({ unraised: debt })),
          ...produced.excludes.map((exclude) => mapRemovedExcludeToLine({ exclude })),
          ...produced.fixtures.map((fixture) => mapRemovedFixtureToLine({ fixture })),
        ],
        projection: produced.projection,
        projectCommand: produced.projectCommand,
        upgradeCommand: mapCommandToUpgradeRemedy({ command, ports }),
      }),
      settingsFile: produced.settingsFile,
      upgradeCommand: mapCommandToUpgradeRemedy({ command, ports }),
    }),
};

export const AUTHORISE: ToolCommand<
  AuthoriseParsed,
  AuthorisedAndProjected,
  VersionTwoRecordPorts
> = {
  parse: parseAuthorise,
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
    const input = createRecordInput({
      ports,
      command,
      located: located.value,
      options: { baseRevision: undefined, target: undefined },
    });
    const authorised = runVersionTwoAuthorise({
      ...input,
      intent: parsed.intent,
      authorising: parsed.authorising,
    });
    if (authorised.outcome === "failed") {
      return createCommandRunFailure({ failure: authorised.error });
    }
    const projection = await projectAfterRecords({
      stages: input.stages,
      fileText: ports.fileText,
      fileRemoval: ports.fileRemoval,
      path: ports.path,
      repoRoot: input.repoRoot,
      change: mapAuthoriseOutcomeToRecordsChange(authorised.value),
    });
    return {
      outcome: "ok",
      value: {
        authorised: authorised.value,
        projectCommand: createRepositoryCommand({
          ...createRemedyLocation({
            path: ports.path,
            repo: parsed.repo,
            invocation: command.remedyInvocation,
          }),
          subcommand: "project",
        }),
        projection,
      },
    };
  },
  print: ({ command, ports, parsed, produced }) =>
    mapRecordCommandToOutcome({
      lines: mapAuthoriseOutcomeToLines({
        address: ownedNameText(parsed.authorising.answers),
        file: parsed.authorising.file,
        outcome: produced.authorised,
      }),
      projection: produced.projection,
      projectCommand: produced.projectCommand,
      upgradeCommand: mapCommandToUpgradeRemedy({ command, ports }),
    }),
};
