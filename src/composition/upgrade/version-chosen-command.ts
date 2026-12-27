import type { Subcommand } from "../../domain/command-line/command-options.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { VERSION_ONE_SETTINGS_FILE_NAME } from "../../domain/settings/upgrade/version-one-file-names.ts";
import { createUpgradeRemedy } from "../../infrastructure/command-line/arguments/tool-invocations.ts";
import type { ShownRequest } from "../../infrastructure/command-line/installation/shown-path.ts";
import { printOutcome } from "../../infrastructure/command-line/outcomes/print-outcome.ts";
import { commandRunPathOf } from "../../infrastructure/command-line/run-path/command-run-path.ts";
import { mapRunLoadFailureToOutcome } from "../../infrastructure/command-line/run-path/run-load-failure-outcome.ts";
import type { CommandHandler } from "../composed-command.ts";
import { createShownRequest, createUnplacedShownRequest } from "../shown-command-paths.ts";
import type { ToolInvocation, ToolPorts } from "../tool-ports.ts";

type RunPathPorts = Pick<ToolPorts, "path" | "fileText">;

export type VersionChoice = {
  readonly ports: RunPathPorts;
  readonly versionOne: CommandHandler;
  readonly versionTwo: CommandHandler;
};

const printRunLoadFailure = (request: {
  readonly command: ToolInvocation;
  readonly upgradeCommand: string | undefined;
  readonly failure: RunLoadFailure;
  readonly shown: ShownRequest;
}): Promise<void> => {
  printOutcome({
    process: request.command.process,
    outcome: mapRunLoadFailureToOutcome(request),
  });
  return Promise.resolve();
};

type LocatedSettingsHandler = (request: {
  readonly command: ToolInvocation;
  readonly repoRoot: AbsolutePath;
}) => Promise<void>;

const chosenCommandOf =
  (
    request: Pick<VersionChoice, "ports" | "versionTwo"> & {
      readonly unlocated: CommandHandler;
      readonly versionOne: LocatedSettingsHandler;
      readonly noSettings: LocatedSettingsHandler;
    },
  ): CommandHandler =>
  (command) => {
    const located = commandRunPathOf({
      command: {
        process: command.process,
        path: request.ports.path,
        fileText: request.ports.fileText,
      },
    });
    if (located.kind === "no-repository") {
      return request.unlocated(command);
    }
    if (located.chosen.outcome === "failed") {
      return printRunLoadFailure({
        command,
        failure: located.chosen.error,
        upgradeCommand: undefined,
        shown: createShownRequest({
          ...request.ports,
          repo: located.repoRoot,
          moduleUrl: command.moduleUrl,
        }),
      });
    }
    switch (located.chosen.value) {
      case "version-1":
        return request.versionOne({ command, repoRoot: located.repoRoot });
      case "version-2":
        return request.versionTwo(command);
      case "no-settings":
        return request.noSettings({ command, repoRoot: located.repoRoot });
    }
  };

export const createNamedSettingsCommand = (request: {
  readonly ports: RunPathPorts;
  readonly run: CommandHandler;
}): CommandHandler =>
  chosenCommandOf({
    ports: request.ports,
    unlocated: request.run,
    versionTwo: request.run,
    noSettings: ({ command }) => request.run(command),
    versionOne: ({ command, repoRoot }) =>
      printRunLoadFailure({
        command,
        shown: createShownRequest({
          ...request.ports,
          repo: repoRoot,
          moduleUrl: command.moduleUrl,
        }),
        upgradeCommand: createUpgradeRemedy({
          path: request.ports.path,
          invocation: command.remedyInvocation,
          arguments: command.process.arguments,
        }),
        failure: {
          context: "settings",
          failure: {
            kind: "upgrade-needed",
            path: VERSION_ONE_SETTINGS_FILE_NAME,
            outdated: "version-one-file",
          },
        },
      }),
  });

export const settingsRequiringCommandOf = (request: VersionChoice): CommandHandler =>
  chosenCommandOf({
    ports: request.ports,
    unlocated: request.versionOne,
    versionOne: ({ command }) => request.versionOne(command),
    versionTwo: request.versionTwo,
    noSettings: ({ command, repoRoot }) =>
      printRunLoadFailure({
        command,
        shown: createShownRequest({
          ...request.ports,
          repo: repoRoot,
          moduleUrl: command.moduleUrl,
        }),
        failure: { context: "settings", failure: { kind: "config-absent", repo: repoRoot } },
        upgradeCommand: undefined,
      }),
  });

export const createNotReadyCommand =
  (request: {
    readonly command: Subcommand;
    readonly settingsFile: RepoPath;
    readonly ports: Pick<ToolPorts, "path">;
  }): CommandHandler =>
  (command) =>
    printRunLoadFailure({
      command,
      upgradeCommand: undefined,
      shown: createUnplacedShownRequest(request.ports),
      failure: {
        context: "command-line",
        failure: {
          kind: "not-ready-yet",
          what: { thing: "command", command: request.command },
          settingsFile: request.settingsFile,
        },
      },
    });
