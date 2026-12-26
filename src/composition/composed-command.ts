import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { UpgradeFailure } from "../application/ports/upgrade/upgrade-stop.ts";
import type { LoadFailure } from "../domain/report/load-failure.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { Result } from "../domain/result.ts";
import { parseInvocation } from "../infrastructure/command-line/arguments/command-arguments.ts";
import type { Subcommand } from "../infrastructure/command-line/arguments/command-line.ts";
import { runHelpText } from "../infrastructure/command-line/arguments/run-help.ts";
import {
  createUpgradeRemedy,
  type RemedyInvocation,
} from "../infrastructure/command-line/arguments/tool-invocations.ts";
import { installedVersionOf } from "../infrastructure/command-line/installation/installed-version.ts";
import { mapFailureToShown } from "../infrastructure/command-line/installation/shown-failure.ts";
import type { ShownRequest } from "../infrastructure/command-line/installation/shown-path.ts";
import {
  type CommandOutcome,
  loadFailureOutcome,
  versionCommandOutcome,
} from "../infrastructure/command-line/outcomes/command-outcome.ts";
import { printOutcome } from "../infrastructure/command-line/outcomes/print-outcome.ts";
import { mapRunLoadFailureToOutcome } from "../infrastructure/command-line/run-path/run-load-failure-outcome.ts";
import { upgradeFailureOutcomeOf } from "../infrastructure/printed-report/upgrade/upgrade-refusal-text.ts";
import { createShownRequest } from "./shown-command-paths.ts";
import type { ToolInput, ToolInvocation } from "./tool-ports.ts";

export type CommandFailure =
  | { readonly failed: "load"; readonly failure: LoadFailure }
  | {
      readonly failed: "run";
      readonly failure: RunLoadFailure;
    }
  | {
      readonly failed: "upgrade";
      readonly failure: UpgradeFailure;
      readonly repoRoot: AbsolutePath;
    };

export type ToolCommand<Parsed, Produced, Ports> = {
  readonly parse: (request: {
    readonly arguments: readonly string[];
  }) => Result<Parsed, LoadFailure>;
  readonly run: (request: {
    readonly command: ToolInvocation;
    readonly ports: Ports;
    readonly parsed: Parsed;
  }) => Promise<Result<Produced, CommandFailure>>;
  readonly print: (request: {
    readonly command: ToolInvocation;
    readonly ports: Ports;
    readonly parsed: Parsed;
    readonly produced: Produced;
    readonly shown: ShownRequest;
  }) => CommandOutcome;
};

export type CommandHandler = (command: ToolInvocation) => Promise<void>;

export type ToolEntry = (command: ToolInput) => Promise<void>;

export type Subcommands = Readonly<Record<Subcommand, CommandHandler>>;

type DispatchPorts = { readonly path: PathPort; readonly fileText: FileTextPort };

type FailurePrinting = {
  readonly shown: ShownRequest;
  readonly failure: CommandFailure;
  readonly command: ToolInvocation;
};

export const loadFailed = (request: {
  readonly failure: LoadFailure;
}): Result<never, CommandFailure> => ({
  outcome: "failed",
  error: { failed: "load", failure: request.failure },
});

export const loadResultOf = <Value>(request: {
  readonly result: Result<Value, LoadFailure>;
}): Result<Value, CommandFailure> =>
  request.result.outcome === "failed"
    ? loadFailed({ failure: request.result.error })
    : request.result;

export const createCommandRunFailure = (request: {
  readonly failure: RunLoadFailure;
}): Result<never, CommandFailure> => ({
  outcome: "failed",
  error: { failed: "run", ...request },
});

const mapFailureToOutcome = (request: FailurePrinting): CommandOutcome => {
  const { shown, failure } = request;
  switch (failure.failed) {
    case "load":
      return loadFailureOutcome({
        failure: mapFailureToShown({ ...shown, failure: failure.failure }),
      });
    case "run":
      return mapRunLoadFailureToOutcome({
        failure: failure.failure,
        shown,
        upgradeCommand: createUpgradeRemedy({
          path: shown.path,
          invocation: request.command.remedyInvocation,
          arguments: request.command.process.arguments,
        }),
      });
    case "upgrade":
      return upgradeFailureOutcomeOf({
        failure: failure.failure,
        placement: { ...shown, repoRoot: failure.repoRoot },
      });
  }
};

export const commandOf =
  <
    Parsed extends { readonly repo: string },
    Produced,
    Ports extends { readonly path: PathPort; readonly fileText: FileTextPort },
  >(request: {
    readonly tool: ToolCommand<Parsed, Produced, Ports>;
    readonly ports: Ports;
  }): CommandHandler =>
  async (command) => {
    const { tool, ports } = request;
    const parsed = tool.parse({ arguments: command.process.arguments });
    if (parsed.outcome === "failed") {
      printOutcome({
        process: command.process,
        outcome: loadFailureOutcome({ failure: parsed.error }),
      });
      return;
    }
    const ran = await tool.run({ command, ports, parsed: parsed.value });
    const shown = createShownRequest({
      path: ports.path,
      fileText: ports.fileText,
      repo: parsed.value.repo,
      moduleUrl: command.moduleUrl,
    });
    printOutcome({
      process: command.process,
      outcome:
        ran.outcome === "failed"
          ? mapFailureToOutcome({ shown, failure: ran.error, command })
          : tool.print({ command, ports, parsed: parsed.value, produced: ran.value, shown }),
    });
  };

export const createStartUpFailedCommand =
  (request: { readonly failure: LoadFailure }): ToolEntry =>
  (command) => {
    printOutcome({
      process: command.process,
      outcome: loadFailureOutcome({ failure: request.failure }),
    });
    return Promise.resolve();
  };

const thrownMessage = (request: { readonly thrown: unknown }): string =>
  request.thrown instanceof Error ? request.thrown.message : String(request.thrown);

type Dispatching = { readonly ports: DispatchPorts; readonly command: ToolInvocation };

const dispatched = (
  request: Dispatching & { readonly subcommands: Subcommands },
): Promise<void> => {
  const { command, ports } = request;
  const invocation = parseInvocation({ arguments: command.process.arguments });
  if (invocation.outcome === "failed") {
    printOutcome({
      process: command.process,
      outcome: loadFailureOutcome({ failure: invocation.error }),
    });
    return Promise.resolve();
  }
  switch (invocation.value.kind) {
    case "help":
      printOutcome({
        process: command.process,
        outcome: { code: 0, text: runHelpText({ topic: invocation.value.topic }) },
      });
      return Promise.resolve();
    case "version":
      printOutcome({
        process: command.process,
        outcome: versionCommandOutcome({
          result: installedVersionOf({ ...ports, moduleUrl: command.moduleUrl }),
        }),
      });
      return Promise.resolve();
    case "run":
      return request.subcommands[invocation.value.subcommand]({
        ...command,
        process: { ...command.process, arguments: invocation.value.arguments },
      });
  }
};

export const createToolCommand =
  (request: {
    readonly subcommands: Subcommands;
    readonly ports: DispatchPorts;
    readonly remedyInvocation: RemedyInvocation;
  }): ToolEntry =>
  (command) =>
    Promise.resolve()
      .then(() =>
        dispatched({
          ...request,
          command: { ...command, remedyInvocation: request.remedyInvocation },
        }),
      )
      .catch((thrown: unknown) => {
        printOutcome({
          process: command.process,
          outcome: loadFailureOutcome({
            failure: { kind: "unexpected-error", detail: thrownMessage({ thrown }) },
          }),
        });
      });
