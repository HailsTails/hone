import { failureDetailOf } from "../../../domain/failure-detail.ts";
import type { PruneOutcome } from "../../../domain/records/debt/prune-outcome.ts";
import type { RecordedDebtEffects } from "../../../domain/records/debt/recorded-debt-effects.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EffectsApplied, ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { ProofRefusal, RecordCommandsDone } from "../../ports/upgrade/proof-outcome.ts";
import type {
  RecordCommandChanges,
  RecordCommandDone,
  RecordCommands,
  CommandRunFailure,
  RecordCommandName,
} from "../../ports/upgrade/record-commands.ts";
import {
  type ProofQueries,
  type ProofWrites,
  restoredAfterRefusal,
  proofWritesAppliedOf,
} from "../proof-writes/proof-writes.ts";
import { mapChangesToEffects, type RecordCommandEffects } from "./record-command-effects.ts";

const RECORD_COMMAND_ORDER: readonly RecordCommandName[] = [
  "project",
  "remove-carried",
  "project",
  "record-debt",
  "project",
  "prune-debt",
  "project",
];

export type RecordCommandsUpgradeRequest = {
  readonly queries: ProofQueries;
  readonly effects: ProofEffects;
  readonly commands: RecordCommands;
  readonly repoRoot: AbsolutePath;
};

export type RecordCommandsState = {
  readonly writes: ProofWrites;
  readonly written: readonly RepoPath[];
  readonly commandsDone: RecordCommandsDone;
};

type DoneCommandRan<Command extends RecordCommandName, Done> = RecordCommandDone<Done> & {
  readonly command: Command;
};

type CommandRan =
  | { readonly command: "project"; readonly changes: RecordCommandChanges }
  | DoneCommandRan<"remove-carried", RecordCommandsDone["removedCarried"]>
  | DoneCommandRan<"record-debt", RecordedDebtEffects>
  | DoneCommandRan<"prune-debt", PruneOutcome>;

const NOTHING_APPLIED: EffectsApplied = { outcome: "all-applied", settled: [] };

const NO_COMMANDS_DONE: RecordCommandsDone = {
  removedCarried: [],
  recordedDebt: [],
  prunedDebt: [],
  prunedRecords: [],
  recountedDebt: [],
  prunedExcludes: [],
  prunedFixtures: [],
  projected: [],
};

const mapDoneToCommandRan = async <Command extends RecordCommandName, Done>(request: {
  readonly command: Command;
  readonly ran: Promise<Result<RecordCommandDone<Done>, CommandRunFailure>>;
}): Promise<Result<DoneCommandRan<Command, Done>, CommandRunFailure>> => {
  const ran = await request.ran;
  return ran.outcome === "failed"
    ? ran
    : { outcome: "ok", value: { command: request.command, ...ran.value } };
};

type CommandRun = (request: {
  readonly commands: RecordCommands;
  readonly written: readonly RepoPath[];
}) => Promise<Result<CommandRan, CommandRunFailure>>;

const COMMAND_RUNS: { readonly [Command in RecordCommandName]: CommandRun } = {
  project: async ({ commands, written }) => {
    const ran = await commands.project({ written });
    return ran.outcome === "failed"
      ? ran
      : { outcome: "ok", value: { command: "project", changes: ran.value } };
  },
  "remove-carried": ({ commands, written }) =>
    mapDoneToCommandRan({ command: "remove-carried", ran: commands.removeCarried({ written }) }),
  "record-debt": ({ commands, written }) =>
    mapDoneToCommandRan({ command: "record-debt", ran: commands.recordDebt({ written }) }),
  "prune-debt": ({ commands, written }) =>
    mapDoneToCommandRan({ command: "prune-debt", ran: commands.pruneDebt({ written }) }),
};

const runCommand = async (request: {
  readonly commands: RecordCommands;
  readonly command: RecordCommandName;
  readonly written: readonly RepoPath[];
}): Promise<Result<CommandRan, CommandRunFailure>> => {
  try {
    return await COMMAND_RUNS[request.command](request);
  } catch (thrown: unknown) {
    return {
      outcome: "failed",
      error: {
        kind: "run-failed",
        failure: {
          context: "shared",
          failure: { kind: "unexpected-error", detail: failureDetailOf({ thrown }) },
        },
      },
    };
  }
};

const mapCommandRanToDone = (request: {
  readonly commandsDone: RecordCommandsDone;
  readonly ran: CommandRan;
  readonly planned: RecordCommandEffects;
}): RecordCommandsDone => {
  const { commandsDone, ran, planned } = request;
  switch (ran.command) {
    case "project":
      return {
        ...commandsDone,
        projected: [
          ...new Set([...commandsDone.projected, ...planned.created, ...planned.changed]),
        ],
      };
    case "remove-carried":
      return { ...commandsDone, removedCarried: [...commandsDone.removedCarried, ...ran.done] };
    case "record-debt":
      return {
        ...commandsDone,
        recordedDebt: [...commandsDone.recordedDebt, ...ran.done.outcomes],
        recountedDebt: [...commandsDone.recountedDebt, ...ran.done.recounted],
      };
    case "prune-debt":
      return {
        ...commandsDone,
        prunedDebt: [...commandsDone.prunedDebt, ...ran.done.debts.removed],
        prunedRecords: [...commandsDone.prunedRecords, ...ran.done.records],
        recountedDebt: [...commandsDone.recountedDebt, ...ran.done.debts.recounted],
        prunedExcludes: [...commandsDone.prunedExcludes, ...ran.done.excludes],
        prunedFixtures: [...commandsDone.prunedFixtures, ...ran.done.fixtures],
      };
  }
};

const writeCommandChanges = (
  request: RecordCommandsUpgradeRequest & {
    readonly state: RecordCommandsState;
    readonly ran: CommandRan;
  },
): Result<RecordCommandsState, ProofRefusal> => {
  const { state, ran } = request;
  const planned = mapChangesToEffects({ ...request, changes: ran.changes });
  if (planned.outcome === "failed") {
    return {
      outcome: "failed",
      error: restoredAfterRefusal({
        effects: request.effects,
        writes: state.writes,
        refusal: planned.error,
      }),
    };
  }
  const applied = proofWritesAppliedOf({
    applied:
      planned.value.effects.length === 0
        ? NOTHING_APPLIED
        : request.effects.apply({ effects: planned.value.effects }),
  });
  if (applied.outcome === "stopped") {
    return {
      outcome: "failed",
      error: restoredAfterRefusal({
        effects: request.effects,
        writes: [...state.writes, ...applied.attempted],
        refusal: {
          kind: "write-refused",
          failure: applied.failure,
          unrestored: [],
          removedByVersionOne: [],
        },
      }),
    };
  }
  return {
    outcome: "ok",
    value: {
      writes: [...state.writes, ...applied.writes],
      written: [...new Set([...state.written, ...planned.value.created])].filter(
        (file) => !planned.value.removed.includes(file),
      ),
      commandsDone: mapCommandRanToDone({
        commandsDone: state.commandsDone,
        ran,
        planned: planned.value,
      }),
    },
  };
};

const runRemainingCommands = async (
  request: RecordCommandsUpgradeRequest & {
    readonly remaining: readonly RecordCommandName[];
    readonly state: RecordCommandsState;
  },
): Promise<Result<RecordCommandsState, ProofRefusal>> => {
  const [command, ...rest] = request.remaining;
  if (command === undefined) {
    return { outcome: "ok", value: request.state };
  }
  const ran = await runCommand({
    commands: request.commands,
    command,
    written: request.state.written,
  });
  if (ran.outcome === "failed") {
    return {
      outcome: "failed",
      error: restoredAfterRefusal({
        effects: request.effects,
        writes: request.state.writes,
        refusal: {
          kind: "record-command-failed",
          command,
          failure: ran.error,
          unrestored: [],
          removedByVersionOne: [],
        },
      }),
    };
  }
  const applied = writeCommandChanges({ ...request, ran: ran.value });
  return applied.outcome === "failed"
    ? applied
    : runRemainingCommands({ ...request, remaining: rest, state: applied.value });
};

export const runRecordCommands = (
  request: RecordCommandsUpgradeRequest & {
    readonly writes: ProofWrites;
    readonly written: readonly RepoPath[];
  },
): Promise<Result<RecordCommandsState, ProofRefusal>> =>
  runRemainingCommands({
    ...request,
    remaining: RECORD_COMMAND_ORDER,
    state: { writes: request.writes, written: request.written, commandsDone: NO_COMMANDS_DONE },
  });
