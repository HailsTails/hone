import { assert, describe, expect, it, type Mock, vi } from "vitest";

import type { UnansweringRecord } from "../../../domain/records/answering/answering.ts";
import type { PruneOutcome } from "../../../domain/records/debt/prune-outcome.ts";
import type { RecordedDebtEffects } from "../../../domain/records/debt/recorded-debt-effects.ts";
import type { RecountedDebt } from "../../../domain/records/debt/recounted-debt.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { Unrestored } from "../../ports/upgrade/proof-outcome.ts";
import type { RecordCommandChanges, RecordCommands } from "../../ports/upgrade/record-commands.ts";
import type { ProofQueries } from "../proof-writes/proof-writes.ts";
import { runRecordCommands } from "./record-commands-upgrade.ts";

const EMPTY_CHANGES = { write: [], remove: [] };

const DEBT_PATH = "/repo/hone-records/debt/loop-keyword.json";

const NOT_PERMITTED = { kind: "parser-text", parser: "node", text: "EPERM" } as const;

const createFakeRecordCommands = (overrides: Partial<RecordCommands>): RecordCommands => ({
  project: vi
    .fn<RecordCommands["project"]>()
    .mockResolvedValue({ outcome: "ok", value: EMPTY_CHANGES }),
  removeCarried: vi
    .fn<RecordCommands["removeCarried"]>()
    .mockResolvedValue({ outcome: "ok", value: { changes: EMPTY_CHANGES, done: [] } }),
  recordDebt: vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: EMPTY_CHANGES,
      done: { outcomes: [], recounted: [], unraised: [], increased: [] },
    },
  }),
  pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: EMPTY_CHANGES,
      done: {
        debts: { removed: [], recounted: [], unraised: [] },
        records: [],
        excludes: [],
        fixtures: [],
      },
    },
  }),
  ...overrides,
});

const createDebtRecording = (recording: {
  readonly changes: RecordCommandChanges;
  readonly done: Partial<RecordedDebtEffects>;
}): RecordCommands["recordDebt"] =>
  vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: recording.changes,
      done: { outcomes: [], recounted: [], unraised: [], increased: [], ...recording.done },
    },
  });

const createDebtPruning = (done: Partial<PruneOutcome>): RecordCommands["pruneDebt"] =>
  vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: EMPTY_CHANGES,
      done: {
        debts: { removed: [], recounted: [], unraised: [] },
        records: [],
        excludes: [],
        fixtures: [],
        ...done,
      },
    },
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

const NOTHING_DONE = {
  removedCarried: [],
  recordedDebt: [],
  prunedDebt: [],
  prunedRecords: [],
  recountedDebt: [],
  projected: [],
};

const createStaleProjectionRun = (file: RepoPath) =>
  ({
    kind: "run-failed",
    failure: {
      context: "shared",
      failure: {
        kind: "projection-stale",
        problem: { scope: "projection", engine: { name: "eslint" }, state: "out-of-date", file },
        projectCommand: "hone project --repo /repo",
      },
    },
  }) as const;

const LOOP_KEYWORD_REACH = {
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
  },
} as const;

describe("runRecordCommands", () => {
  it("projects before and after each record command, each time over the files written so far", async () => {
    const roots = everyOk({
      entries: ["/repo/a.mjs", "/repo/b.mjs", "/repo/c.mjs", "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [aMjs, bMjs, cMjs, repoRoot] = roots.value;
    const paths = everyOk({
      entries: ["hone.config.json", "a.mjs", "b.mjs", "c.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [settings, firstProjected, secondProjected, thirdProjected] = paths.value;
    const commands = createFakeRecordCommands({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValueOnce(projectionWriting(firstProjected, "a"))
        .mockResolvedValueOnce(projectionWriting(secondProjected, "b"))
        .mockResolvedValueOnce(projectionWriting(thirdProjected, "c"))
        .mockResolvedValue({ outcome: "ok", value: EMPTY_CHANGES }),
    });
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(addedFile(aMjs, "a"))
      .mockReturnValueOnce(addedFile(bMjs, "b"))
      .mockReturnValueOnce(addedFile(cMjs, "c"));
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
      repoRoot,
      writes: [],
      written: [settings],
    });

    const projectedOver = vi.mocked(commands.project).mock.calls;

    expect(projectedOver).toEqual([
      [{ written: [settings] }],
      [{ written: [settings, firstProjected] }],
      [{ written: [settings, firstProjected, secondProjected] }],
      [{ written: [settings, firstProjected, secondProjected, thirdProjected] }],
    ]);
  });

  it("removes carried records that answer nothing, records debt and prunes debt, each over the files written so far", async () => {
    const roots = everyOk({
      entries: ["/repo/a.mjs", "/repo/b.mjs", "/repo/c.mjs", "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [aMjs, bMjs, cMjs, repoRoot] = roots.value;
    const paths = everyOk({
      entries: ["hone.config.json", "a.mjs", "b.mjs", "c.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [settings, first, second, third] = paths.value;
    const commands = createFakeRecordCommands({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValueOnce(projectionWriting(first, "a"))
        .mockResolvedValueOnce(projectionWriting(second, "b"))
        .mockResolvedValueOnce(projectionWriting(third, "c"))
        .mockResolvedValue({ outcome: "ok", value: EMPTY_CHANGES }),
    });
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(addedFile(aMjs, "a"))
      .mockReturnValueOnce(addedFile(bMjs, "b"))
      .mockReturnValueOnce(addedFile(cMjs, "c"));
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
      repoRoot,
      writes: [],
      written: [settings],
    });

    const removedOver = vi.mocked(commands.removeCarried).mock.calls;
    const recordedOver = vi.mocked(commands.recordDebt).mock.calls;
    const prunedOver = vi.mocked(commands.pruneDebt).mock.calls;

    expect(removedOver).toEqual([[{ written: [settings, first] }]]);
    expect(recordedOver).toEqual([[{ written: [settings, first, second] }]]);
    expect(prunedOver).toEqual([[{ written: [settings, first, second, third] }]]);
  });

  it("applies the files a record command writes, hands them to every later record command, and keeps what it did", async () => {
    const roots = everyOk({
      entries: ["/repo/hone-records/debt/loop-keyword.json", "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [debtPath, repoRoot] = roots.value;
    const paths = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "src/c.ts", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, recordedFile, settings] = paths.value;
    const recorded = {
      address: "loop-keyword#loops",
      file: recordedFile,
      ruleSet: TOOL_RULE_SET,
      effect: "recorded",
      findings: 1,
    } as const;
    const commands = createFakeRecordCommands({
      recordDebt: createDebtRecording({
        changes: { write: [{ file: debtFile, text: "the debt" }], remove: [] },
        done: { outcomes: [recorded] },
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
      repoRoot,
      writes: [],
      written: [settings],
    });

    const prunedOver = vi.mocked(commands.pruneDebt).mock.calls;

    expect(commandsDone).toEqual({
      outcome: "ok",
      value: {
        writes: [{ kind: "file-created", path: debtPath }],
        written: [settings, debtFile],
        commandsDone: { ...NOTHING_DONE, recordedDebt: [recorded] },
      },
    });
    expect(prunedOver).toEqual([[{ written: [settings, debtFile] }]]);
  });

  it("keeps each stale record prune-debt removed that is not debt", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/loop-keyword.json",
        "src/gone.ts",
        "hone.config.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [placedFile, goneFile, settings] = paths.value;
    const staleLocation: UnansweringRecord = {
      placed: {
        place: { file: placedFile, index: 0 },
        record: {
          kind: "authorised-location",
          ...LOOP_KEYWORD_REACH,
          holding: {
            held: "carried",
            entry: {},
            lacks: [],
            standing: { judgement: "established" },
            binding: {},
          },
          file: goneFile,
        },
      },
      reason: "file-gone",
    };
    const commands = createFakeRecordCommands({
      pruneDebt: createDebtPruning({ records: [staleLocation] }),
    });

    const commandsDone = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: repoRoot.value,
      writes: [],
      written: [settings],
    });

    expect(commandsDone).toEqual({
      outcome: "ok",
      value: {
        writes: [],
        written: [settings],
        commandsDone: { ...NOTHING_DONE, prunedRecords: [staleLocation] },
      },
    });
  });

  it("keeps the counts both debt commands lowered, in command order", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "src/a.ts", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, recordedFile, settings] = paths.value;
    const loweredByRecording: RecountedDebt = {
      place: { file: debtFile, index: 0 },
      debt: {
        kind: "debt",
        ...LOOP_KEYWORD_REACH,
        findings: 3,
        holding: { held: "stated" },
        file: recordedFile,
      },
      findings: 2,
    };
    const loweredByPruning: RecountedDebt = {
      ...loweredByRecording,
      place: { file: debtFile, index: 1 },
      findings: 0,
    };
    const commands = createFakeRecordCommands({
      recordDebt: createDebtRecording({
        changes: EMPTY_CHANGES,
        done: { recounted: [loweredByRecording] },
      }),
      pruneDebt: createDebtPruning({
        debts: { removed: [], recounted: [loweredByPruning], unraised: [] },
      }),
    });

    const ran = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: repoRoot.value,
      writes: [],
      written: [settings],
    });

    expect(ran).toEqual({
      outcome: "ok",
      value: {
        writes: [],
        written: [settings],
        commandsDone: { ...NOTHING_DONE, recountedDebt: [loweredByRecording, loweredByPruning] },
      },
    });
  });

  it("stops at a prune-debt that finds the projection stale and undoes what was written", async () => {
    const roots = everyOk({
      entries: ["/repo/hone.config.json", "/repo/hone-records", "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [configJson, records, repoRoot] = roots.value;
    const paths = everyOk({
      entries: ["hone.config.json", "hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [settings, projection] = paths.value;
    const staleRun = createStaleProjectionRun(projection);
    const commands = createFakeRecordCommands({
      pruneDebt: vi
        .fn<RecordCommands["pruneDebt"]>()
        .mockResolvedValue({ outcome: "failed", error: staleRun }),
    });
    const originalSettings = { kind: "file-created", path: configJson } as const;
    const recordsDirectory = { kind: "directory-created", path: records } as const;
    const unrestored = [
      {
        written: "file-created",
        path: configJson,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ] as const;
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);

    const commandsDone = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo },
      commands,
      repoRoot,
      writes: [recordsDirectory, originalSettings],
      written: [settings],
    });

    const undone = undo.mock.calls;

    expect(commandsDone).toEqual({
      outcome: "failed",
      error: {
        kind: "record-command-failed",
        command: "prune-debt",
        failure: staleRun,
        unrestored,
        removedByVersionOne: [],
      },
    });
    expect(undone).toEqual([[{ writes: [originalSettings, recordsDirectory] }]]);
  });

  it("projects no more after a prune-debt that finds the projection stale", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone.config.json", "hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [settings, projection] = paths.value;
    const commands = createFakeRecordCommands({
      pruneDebt: vi
        .fn<RecordCommands["pruneDebt"]>()
        .mockResolvedValue({ outcome: "failed", error: createStaleProjectionRun(projection) }),
    });

    await runRecordCommands({
      queries: queryWith({}),
      effects: {
        apply: vi.fn<ProofEffects["apply"]>(),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      commands,
      repoRoot: repoRoot.value,
      writes: [],
      written: [settings],
    });

    const projectedOver = vi.mocked(commands.project).mock.calls;

    expect(projectedOver).toEqual([
      [{ written: [settings] }],
      [{ written: [settings] }],
      [{ written: [settings] }],
    ]);
  });

  it("names a record command that throws as its failed run", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      repoRoot: repoRoot.value,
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
    const roots = everyOk({
      entries: ["/repo/hone.config.json", "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [configJson, repoRoot] = roots.value;
    const paths = everyOk({
      entries: ["hone.config.json", "hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [settings, file] = paths.value;
    const written = configJson;
    const unrestored = [
      {
        written: "file-created",
        path: written,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ] satisfies readonly Unrestored[];
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);
    const apply = vi.fn<ProofEffects["apply"]>();
    const commands = createFakeRecordCommands({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue(projectionWriting(file, "projection")),
    });

    const commandsDone = await runRecordCommands({
      queries: queryWith({ join: vi.fn<PathPort["join"]>().mockReturnValue(file) }),
      effects: { apply, undo },
      commands,
      repoRoot,
      writes: [{ kind: "file-created", path: written }],
      written: [settings],
    });

    expect(commandsDone).toEqual({
      outcome: "failed",
      error: { kind: "unplaceable-path", file, unrestored, removedByVersionOne: [] },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("refuses the write when applying a record command's files stops", async () => {
    const roots = everyOk({
      entries: [DEBT_PATH, "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [debtPath, repoRoot] = roots.value;
    const debtFile = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtFile.outcome === "ok");
    const commands = createFakeRecordCommands({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue(projectionWriting(debtFile.value, "new")),
    });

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
            detail: NOT_PERMITTED,
          },
        }),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]),
      },
      commands,
      repoRoot,
      writes: [],
      written: [],
    });

    expect(commandsDone).toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: { kind: "unwritable", path: debtPath, detail: NOT_PERMITTED },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
  });

  it("undoes what was written, the record command's attempt included, when applying its files stops", async () => {
    const roots = everyOk({
      entries: [DEBT_PATH, "/repo", "/repo/hone.config.json"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [debtPath, repoRoot, configJson] = roots.value;
    const debtFile = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtFile.outcome === "ok");
    const commands = createFakeRecordCommands({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue(projectionWriting(debtFile.value, "new")),
    });
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);
    const configWrite = { kind: "file-created", path: configJson } as const;

    await runRecordCommands({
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
            detail: NOT_PERMITTED,
          },
        }),
        undo,
      },
      commands,
      repoRoot,
      writes: [configWrite],
      written: [],
    });

    const undone = undo.mock.calls;

    expect(undone).toEqual([
      [{ writes: [{ kind: "file-replaced", path: debtPath, original: "old" }, configWrite] }],
    ]);
  });
});
