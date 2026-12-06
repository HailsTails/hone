import { assert, describe, expect, it, type Mock, vi } from "vitest";

import type { UnansweringRecord } from "../../../domain/records/answering/answering.ts";
import type { RecountedDebt } from "../../../domain/records/debt/recounted-debt.ts";
import type { StatedDebt } from "../../../domain/records/hone-records/hone-record.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { Unrestored } from "../../ports/upgrade/proof-outcome.ts";
import type { RecordCommands } from "../../ports/upgrade/record-commands.ts";
import type { ProofQueries } from "../proof-writes/proof-writes.ts";
import { runRecordCommands } from "./record-commands-upgrade.ts";

const EMPTY_CHANGES = { write: [], remove: [] };

const commandsWith = (overrides: Partial<RecordCommands>): RecordCommands => ({
  project: vi
    .fn<RecordCommands["project"]>()
    .mockResolvedValue({ outcome: "ok", value: EMPTY_CHANGES }),
  removeCarried: vi
    .fn<RecordCommands["removeCarried"]>()
    .mockResolvedValue({ outcome: "ok", value: { changes: EMPTY_CHANGES, done: [] } }),
  recordDebt: vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: { changes: EMPTY_CHANGES, done: { outcomes: [], recounted: [] } },
  }),
  pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: EMPTY_CHANGES,
      done: { debts: { removed: [], recounted: [] }, records: [], excludes: [] },
    },
  }),
  ...overrides,
});

const queryWith = ({
  read = vi.fn<FileTextPort["read"]>(),
  kindOf = vi.fn<EntryKindPort["kindOf"]>(),
  join = vi.fn<PathPort["join"]>(),
  directoryOf = vi.fn<PathPort["directoryOf"]>(),
}: Partial<{
  readonly read: FileTextPort["read"];
  readonly kindOf: EntryKindPort["kindOf"];
  readonly join: PathPort["join"];
  readonly directoryOf: PathPort["directoryOf"];
}>): ProofQueries => ({
  fileText: { read, exists: vi.fn() },
  entryKind: { kindOf },
  path: { join, relative: vi.fn(), directoryOf },
});

const expectMissingFile = (lookup: Mock<EntryKindPort["kindOf"]>) =>
  lookup
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("directory");

const queryCreatedFiles = (request: {
  readonly join: PathPort["join"];
  readonly parent: string;
  readonly kindOf: EntryKindPort["kindOf"];
}): ProofQueries =>
  queryWith({
    join: request.join,
    directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValue(request.parent),
    kindOf: request.kindOf,
  });

const addedFile = (path: AbsolutePath, text: string): ReturnType<ProofEffects["apply"]> => ({
  outcome: "all-applied",
  settled: [{ effect: { kind: "create-file", path, text }, outcome: "applied" }],
});

const projectionWriting = (
  file: RepoPath,
  text: string,
): Awaited<ReturnType<RecordCommands["project"]>> => ({
  outcome: "ok",
  value: { write: [{ file, text }], remove: [] },
});

const PROJECTION_FILE = "hone.eslint.mjs";

const SETTINGS_FILE = "hone.config.json";

const DEBT_FILE = "hone-records/debt/loop-keyword.json";

const LOCATION_FILE = "hone-records/authorised-locations/loop-keyword.json";

const LOOP_KEYWORD = { ruleSet: TOOL_RULE_SET, name: "loop-keyword" };

const STATED_LOOP_DEBT = {
  kind: "debt",
  symptom: LOOP_KEYWORD,
  reach: { reaches: "one-check", check: { name: "loops", symptom: LOOP_KEYWORD } },
  findings: 3,
  holding: { held: "stated" },
} satisfies Omit<StatedDebt, "file">;

const createStaleProjectionRun = (paths: { readonly projectionFile: RepoPath }) => {
  const staleProjectionRun = {
    kind: "run-failed",
    failure: {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "projection",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: paths.projectionFile,
        },
        projectCommand: "hone project --repo /repo",
      },
    },
  } as const;
  return staleProjectionRun;
};

describe("runRecordCommands", () => {
  it("projects, removes carried records that answer nothing, projects, records debt, projects, prunes debt and projects, each over the files written so far", async () => {
    const paths = everyOk({
      entries: [SETTINGS_FILE, "a.mjs", "b.mjs", "c.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [settings, firstProjected, secondProjected, thirdProjected] = paths.value;
    const commands = commandsWith({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValueOnce(projectionWriting(firstProjected, "a"))
        .mockResolvedValueOnce(projectionWriting(secondProjected, "b"))
        .mockResolvedValueOnce(projectionWriting(thirdProjected, "c"))
        .mockResolvedValue({ outcome: "ok", value: EMPTY_CHANGES }),
    });
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(addedFile(absoluteRootOf("/repo/a.mjs"), "a"))
      .mockReturnValueOnce(addedFile(absoluteRootOf("/repo/b.mjs"), "b"))
      .mockReturnValueOnce(addedFile(absoluteRootOf("/repo/c.mjs"), "c"));
    const kindOf = expectMissingFile(vi.fn<EntryKindPort["kindOf"]>());
    expectMissingFile(kindOf);
    expectMissingFile(kindOf);
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/a.mjs")
      .mockReturnValueOnce("/repo/b.mjs")
      .mockReturnValueOnce("/repo/c.mjs");
    await runRecordCommands({
      queries: queryCreatedFiles({ join, parent: "/repo", kindOf }),
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [],
      written: [settings],
    });
    expect({
      projectedOver: vi.mocked(commands.project).mock.calls,
      removedOver: vi.mocked(commands.removeCarried).mock.calls,
      recordedOver: vi.mocked(commands.recordDebt).mock.calls,
      prunedOver: vi.mocked(commands.pruneDebt).mock.calls,
    }).toEqual({
      projectedOver: [
        [{ written: [settings] }],
        [{ written: [settings, firstProjected] }],
        [{ written: [settings, firstProjected, secondProjected] }],
        [{ written: [settings, firstProjected, secondProjected, thirdProjected] }],
      ],
      removedOver: [[{ written: [settings, firstProjected] }]],
      recordedOver: [[{ written: [settings, firstProjected, secondProjected] }]],
      prunedOver: [[{ written: [settings, firstProjected, secondProjected, thirdProjected] }]],
    });
  });

  it("applies the files a record command writes, hands them to every later record command, and keeps what it did", async () => {
    const paths = everyOk({
      entries: [DEBT_FILE, "src/c.ts", SETTINGS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, cTs, settings] = paths.value;
    const debtPath = absoluteRootOf("/repo/hone-records/debt/loop-keyword.json");
    const recorded = {
      address: "loop-keyword#loops",
      file: cTs,
      ruleSet: TOOL_RULE_SET,
      effect: "recorded",
      findings: 1,
    } as const;
    const commands = commandsWith({
      recordDebt: vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          changes: { write: [{ file: debtFile, text: "the debt" }], remove: [] },
          done: { outcomes: [recorded], recounted: [] },
        },
      }),
    });
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(addedFile(debtPath, "the debt"));

    const commandsDone = await runRecordCommands({
      queries: queryCreatedFiles({
        join: vi.fn<PathPort["join"]>().mockReturnValue(debtPath),
        parent: "/repo/hone-records/debt",
        kindOf: expectMissingFile(vi.fn<EntryKindPort["kindOf"]>()),
      }),
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [],
      written: [settings],
    });

    expect({
      commandsDone,
      prunedOver: vi.mocked(commands.pruneDebt).mock.calls,
    }).toEqual({
      commandsDone: {
        outcome: "ok",
        value: {
          writes: [{ kind: "file-created", path: debtPath }],
          written: [settings, debtFile],
          commandsDone: {
            removedCarried: [],
            recordedDebt: [recorded],
            prunedDebt: [],
            prunedRecords: [],
            recountedDebt: [],
            projected: [],
          },
        },
      },
      prunedOver: [[{ written: [settings, debtFile] }]],
    });
  });

  it("keeps each stale record prune-debt removed that is not debt", async () => {
    const paths = everyOk({
      entries: [LOCATION_FILE, "src/gone.ts", SETTINGS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [locationFile, goneTs, settings] = paths.value;
    const symptom = { ruleSet: TOOL_RULE_SET, name: "loop-keyword" };
    const staleLocation: UnansweringRecord = {
      placed: {
        place: { file: locationFile, index: 0 },
        record: {
          kind: "authorised-location",
          symptom,
          reach: { reaches: "one-check", check: { name: "loops", symptom } },
          file: goneTs,
          holding: {
            held: "carried",
            entry: {},
            lacks: [],
            standing: { judgement: "established" },
            binding: {},
          },
        },
      },
      reason: "file-gone",
    };
    const commands = commandsWith({
      pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          changes: EMPTY_CHANGES,
          done: { debts: { removed: [], recounted: [] }, records: [staleLocation], excludes: [] },
        },
      }),
    });

    const commandsDone = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [],
      written: [settings],
    });

    expect(commandsDone).toEqual({
      outcome: "ok",
      value: {
        writes: [],
        written: [settings],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [staleLocation],
          recountedDebt: [],
          projected: [],
        },
      },
    });
  });

  it("keeps the counts both debt commands lowered, in command order", async () => {
    const paths = everyOk({
      entries: [DEBT_FILE, "src/a.ts", SETTINGS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, aTs, settings] = paths.value;
    const loweredByRecording: RecountedDebt = {
      place: { file: debtFile, index: 0 },
      debt: { ...STATED_LOOP_DEBT, file: aTs },
      findings: 2,
    };
    const loweredByPruning: RecountedDebt = {
      ...loweredByRecording,
      place: { file: debtFile, index: 1 },
      findings: 0,
    };
    const commands = commandsWith({
      recordDebt: vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
        outcome: "ok",
        value: { changes: EMPTY_CHANGES, done: { outcomes: [], recounted: [loweredByRecording] } },
      }),
      pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          changes: EMPTY_CHANGES,
          done: {
            debts: { removed: [], recounted: [loweredByPruning] },
            records: [],
            excludes: [],
          },
        },
      }),
    });

    const ran = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [],
      written: [settings],
    });

    expect(ran).toEqual({
      outcome: "ok",
      value: {
        writes: [],
        written: [settings],
        commandsDone: {
          removedCarried: [],
          recordedDebt: [],
          prunedDebt: [],
          prunedRecords: [],
          recountedDebt: [loweredByRecording, loweredByPruning],
          projected: [],
        },
      },
    });
  });

  it("stops at a prune-debt that finds the projection stale, runs no later record command, and undoes what was written", async () => {
    const paths = everyOk({
      entries: [SETTINGS_FILE, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfigJson, projectionFile] = paths.value;

    const staleProjectionRun = createStaleProjectionRun({ projectionFile });

    const commands = commandsWith({
      pruneDebt: vi
        .fn<RecordCommands["pruneDebt"]>()
        .mockResolvedValue({ outcome: "failed", error: staleProjectionRun }),
    });
    const originalSettings = {
      kind: "file-created",
      path: absoluteRootOf("/repo/hone.config.json"),
    } as const;
    const recordsDirectory = {
      kind: "directory-created",
      path: absoluteRootOf("/repo/hone-records"),
    } as const;
    const unrestored = [
      { written: "file-created", path: originalSettings.path, detail: "EBUSY" },
    ] as const;
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);

    const commandsDone = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [recordsDirectory, originalSettings],
      written: [honeConfigJson],
    });

    expect({
      commandsDone,
      projectedOver: vi.mocked(commands.project).mock.calls,
      undone: undo.mock.calls,
    }).toEqual({
      commandsDone: {
        outcome: "failed",
        error: {
          kind: "record-command-failed",
          command: "prune-debt",
          failure: staleProjectionRun,
          unrestored,
          removedByVersionOne: [],
        },
      },
      projectedOver: [
        [{ written: [honeConfigJson] }],
        [{ written: [honeConfigJson] }],
        [{ written: [honeConfigJson] }],
      ],
      undone: [[{ writes: [originalSettings, recordsDirectory] }]],
    });
  });

  it("names a record command that throws as its failed run", async () => {
    const nothing = { write: [], remove: [] };
    const commands: RecordCommands = {
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue({ outcome: "ok", value: nothing }),
      removeCarried: vi
        .fn<RecordCommands["removeCarried"]>()
        .mockRejectedValue(new Error("the run threw")),
      recordDebt: vi.fn<RecordCommands["recordDebt"]>(),
      pruneDebt: vi.fn<RecordCommands["pruneDebt"]>(),
    };

    const commandsDone = await runRecordCommands({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>(), exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>(),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: {
        apply: vi.fn<ProofEffects["apply"]>(),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]),
      },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [],
      written: [],
    });

    expect(commandsDone).toEqual({
      outcome: "failed",
      error: {
        kind: "record-command-failed",
        command: "remove-carried",
        failure: {
          kind: "run-failed",
          failure: {
            context: "shared",
            failure: { kind: "unexpected-error", detail: "the run threw" },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
  });

  it("keeps a failed undo when a record command's change cannot be placed", async () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, SETTINGS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, honeConfigJson] = paths.value;

    const file = honeEslintMjs;
    const written = absoluteRootOf("/repo/hone.config.json");
    const unrestored = [
      { written: "file-created", path: written, detail: "EBUSY" },
    ] satisfies readonly Unrestored[];
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);
    const apply = vi.fn<ProofEffects["apply"]>();
    const commands = commandsWith({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue(projectionWriting(file, "projection")),
    });

    const commandsDone = await runRecordCommands({
      queries: queryWith({ join: vi.fn<PathPort["join"]>().mockReturnValue(file) }),
      effects: { apply, undo },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [{ kind: "file-created", path: written }],
      written: [honeConfigJson],
    });

    expect(commandsDone).toEqual({
      outcome: "failed",
      error: { kind: "unplaceable-path", file, unrestored, removedByVersionOne: [] },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("undoes what was written, the record command's attempt included, when applying its files stops", async () => {
    const loopKeywordJson = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(loopKeywordJson.outcome === "ok");

    const debtPath = absoluteRootOf("/repo/hone-records/debt/loop-keyword.json");
    const commands = commandsWith({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue(projectionWriting(loopKeywordJson.value, "new")),
    });
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);

    const commandsDone = await runRecordCommands({
      queries: queryWith({
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: "old" }),
        kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("file"),
        join: vi.fn<PathPort["join"]>().mockReturnValueOnce(debtPath),
      }),
      effects: {
        apply: vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
          outcome: "stopped",
          settled: [],
          stopped: {
            effect: { kind: "replace-file", path: debtPath, text: "new", original: "old" },
            outcome: "failed",
            detail: "EPERM",
          },
        }),
        undo,
      },
      commands,
      repoRoot: absoluteRootOf("/repo"),
      writes: [{ kind: "file-created", path: absoluteRootOf("/repo/hone.config.json") }],
      written: [],
    });

    expect({ commandsDone, undone: undo.mock.calls }).toEqual({
      commandsDone: {
        outcome: "failed",
        error: {
          kind: "write-refused",
          failure: { kind: "unwritable", path: debtPath, detail: "EPERM" },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      undone: [
        [
          {
            writes: [
              { kind: "file-replaced", path: debtPath, original: "old" },
              { kind: "file-created", path: absoluteRootOf("/repo/hone.config.json") },
            ],
          },
        ],
      ],
    });
  });
});
