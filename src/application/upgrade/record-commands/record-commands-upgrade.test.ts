import { assert, describe, expect, it, type Mock, vi } from "vitest";

import type { UnansweringRecord } from "../../../domain/records/answering/answering.ts";
import type { PruneOutcome } from "../../../domain/records/debt/prune-outcome.ts";
import type { RecordedDebtEffects } from "../../../domain/records/debt/recorded-debt-effects.ts";
import type { RecountedDebt } from "../../../domain/records/debt/recounted-debt.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { Unrestored } from "../../ports/upgrade/proof-outcome.ts";
import type { RecordCommandChanges, RecordCommands } from "../../ports/upgrade/record-commands.ts";
import type { ProofQueries } from "../proof-writes/proof-writes.ts";
import { runRecordCommands } from "./record-commands-upgrade.ts";

const EMPTY_CHANGES = { write: [], remove: [] };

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
      done: { outcomes: [], recounted: [], increased: [] },
    },
  }),
  pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: EMPTY_CHANGES,
      done: {
        debts: { removed: [], recounted: [] },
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
      done: { outcomes: [], recounted: [], increased: [], ...recording.done },
    },
  });

const createDebtPruning = (done: Partial<PruneOutcome>): RecordCommands["pruneDebt"] =>
  vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: EMPTY_CHANGES,
      done: {
        debts: { removed: [], recounted: [] },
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
  prunedExcludes: [],
  projected: [],
};

const createStaleProjectionRun = (file: RepoPath) =>
  ({
    kind: "run-failed",
    failure: {
      context: "projection",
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

const PROJECTED_PATHS = {
  aMjs: "/repo/a.mjs",
  bMjs: "/repo/b.mjs",
  cMjs: "/repo/c.mjs",
  repoRoot: "/repo",
};

describe("runRecordCommands", () => {
  it("projects before and after each record command, each time over the files written so far", async () => {
    const absolutePaths = PROJECTED_PATHS;
    assert(areAbsolutePaths(absolutePaths));
    const { aMjs, bMjs, cMjs, repoRoot } = absolutePaths;
    const repoPaths = {
      settings: "hone.config.json",
      firstProjected: "a.mjs",
      secondProjected: "b.mjs",
      thirdProjected: "c.mjs",
    };
    assert(areRepoPaths(repoPaths));
    const { settings, firstProjected, secondProjected, thirdProjected } = repoPaths;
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
      [
        {
          written: [settings, firstProjected, secondProjected, thirdProjected],
        },
      ],
    ]);
  });

  it("removes carried records that answer nothing, records debt and prunes debt, each over the files written so far", async () => {
    const absolutePaths = PROJECTED_PATHS;
    assert(areAbsolutePaths(absolutePaths));
    const { aMjs, bMjs, cMjs, repoRoot } = absolutePaths;
    const repoPaths = {
      settings: "hone.config.json",
      first: "a.mjs",
      second: "b.mjs",
      third: "c.mjs",
    };
    assert(areRepoPaths(repoPaths));
    const { settings, first, second, third } = repoPaths;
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
    const debtPath = createAbsoluteRoot("/repo/hone-records/debt/loop-keyword.json");
    assert(debtPath.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtFile.outcome === "ok");
    const recordedFile = createRepoPath("src/c.ts");
    assert(recordedFile.outcome === "ok");
    const settings = createRepoPath("hone.config.json");
    assert(settings.outcome === "ok");
    const recorded = {
      address: "loop-keyword#loops",
      file: recordedFile.value,
      ruleSet: TOOL_RULE_SET,
      effect: "recorded",
      findings: 1,
    } as const;
    const commands = createFakeRecordCommands({
      recordDebt: createDebtRecording({
        changes: { write: [{ file: debtFile.value, text: "the debt" }], remove: [] },
        done: { outcomes: [recorded] },
      }),
    });
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(addedFile(debtPath.value, "the debt"));

    const commandsDone = await runRecordCommands({
      queries: queryCreatedFiles({
        join: vi.fn<PathPort["join"]>().mockReturnValue(debtPath.value),
        parent: "/repo/hone-records/debt",
        kindOf: expectMissingFile(vi.fn<EntryKindPort["kindOf"]>()),
      }),
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: repoRoot.value,
      writes: [],
      written: [settings.value],
    });

    const prunedOver = vi.mocked(commands.pruneDebt).mock.calls;

    expect(commandsDone).toEqual({
      outcome: "ok",
      value: {
        writes: [{ kind: "file-created", path: debtPath.value }],
        written: [settings.value, debtFile.value],
        commandsDone: { ...NOTHING_DONE, recordedDebt: [recorded] },
      },
    });
    expect(prunedOver).toEqual([[{ written: [settings.value, debtFile.value] }]]);
  });

  it("keeps each stale record prune-debt removed that is not debt", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const placedFile = createRepoPath("hone-records/authorised-locations/loop-keyword.json");
    assert(placedFile.outcome === "ok");
    const goneFile = createRepoPath("src/gone.ts");
    assert(goneFile.outcome === "ok");
    const settings = createRepoPath("hone.config.json");
    assert(settings.outcome === "ok");
    const staleLocation: UnansweringRecord = {
      placed: {
        place: { file: placedFile.value, index: 0 },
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
          file: goneFile.value,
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
      written: [settings.value],
    });

    expect(commandsDone).toEqual({
      outcome: "ok",
      value: {
        writes: [],
        written: [settings.value],
        commandsDone: { ...NOTHING_DONE, prunedRecords: [staleLocation] },
      },
    });
  });

  it("keeps each exclude entry prune-debt removed from the settings", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = { staleExclude: "generated/old", settings: "hone.config.json" };
    assert(areRepoPaths(paths));
    const { staleExclude, settings } = paths;
    const commands = createFakeRecordCommands({
      pruneDebt: createDebtPruning({ excludes: [staleExclude] }),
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
        commandsDone: {
          ...NOTHING_DONE,
          prunedExcludes: [staleExclude],
        },
      },
    });
  });

  it("keeps the counts both debt commands lowered, in command order", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtFile.outcome === "ok");
    const recordedFile = createRepoPath("src/a.ts");
    assert(recordedFile.outcome === "ok");
    const settings = createRepoPath("hone.config.json");
    assert(settings.outcome === "ok");
    const loweredByRecording: RecountedDebt = {
      place: { file: debtFile.value, index: 0 },
      debt: {
        kind: "debt",
        ...LOOP_KEYWORD_REACH,
        findings: 3,
        holding: { held: "stated" },
        file: recordedFile.value,
      },
      findings: 2,
    };
    const loweredByPruning: RecountedDebt = {
      ...loweredByRecording,
      place: { file: debtFile.value, index: 1 },
      findings: 0,
    };
    const commands = createFakeRecordCommands({
      recordDebt: createDebtRecording({
        changes: EMPTY_CHANGES,
        done: { recounted: [loweredByRecording] },
      }),
      pruneDebt: createDebtPruning({
        debts: { removed: [], recounted: [loweredByPruning] },
      }),
    });

    const ran = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo: vi.fn<ProofEffects["undo"]>() },
      commands,
      repoRoot: repoRoot.value,
      writes: [],
      written: [settings.value],
    });

    expect(ran).toEqual({
      outcome: "ok",
      value: {
        writes: [],
        written: [settings.value],
        commandsDone: { ...NOTHING_DONE, recountedDebt: [loweredByRecording, loweredByPruning] },
      },
    });
  });

  it("stops at a prune-debt that finds the projection stale and undoes what was written", async () => {
    const configJson = createAbsoluteRoot("/repo/hone.config.json");
    assert(configJson.outcome === "ok");
    const records = createAbsoluteRoot("/repo/hone-records");
    assert(records.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settings = createRepoPath("hone.config.json");
    assert(settings.outcome === "ok");
    const projection = createRepoPath("hone.eslint.mjs");
    assert(projection.outcome === "ok");
    const staleRun = createStaleProjectionRun(projection.value);
    const commands = createFakeRecordCommands({
      pruneDebt: vi
        .fn<RecordCommands["pruneDebt"]>()
        .mockResolvedValue({ outcome: "failed", error: staleRun }),
    });
    const originalSettings = { kind: "file-created", path: configJson.value } as const;
    const recordsDirectory = { kind: "directory-created", path: records.value } as const;
    const unrestored = [
      {
        written: "file-created",
        path: configJson.value,
        detail: { kind: "undo-failed", detail: "EBUSY" },
      },
    ] as const;
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);

    const commandsDone = await runRecordCommands({
      queries: queryWith({}),
      effects: { apply: vi.fn<ProofEffects["apply"]>(), undo },
      commands,
      repoRoot: repoRoot.value,
      writes: [recordsDirectory, originalSettings],
      written: [settings.value],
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
    const settings = createRepoPath("hone.config.json");
    assert(settings.outcome === "ok");
    const projection = createRepoPath("hone.eslint.mjs");
    assert(projection.outcome === "ok");
    const commands = createFakeRecordCommands({
      pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
        outcome: "failed",
        error: createStaleProjectionRun(projection.value),
      }),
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
      written: [settings.value],
    });

    const projectedOver = vi.mocked(commands.project).mock.calls;

    expect(projectedOver).toEqual([
      [{ written: [settings.value] }],
      [{ written: [settings.value] }],
      [{ written: [settings.value] }],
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
            context: "command-line",
            failure: { kind: "unexpected-error", detail: "the run threw" },
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
  });

  it("keeps a failed undo when a record command's change cannot be placed", async () => {
    const configJson = createAbsoluteRoot("/repo/hone.config.json");
    assert(configJson.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const settings = createRepoPath("hone.config.json");
    assert(settings.outcome === "ok");
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const written = configJson.value;
    const unrestored = [
      { written: "file-created", path: written, detail: { kind: "undo-failed", detail: "EBUSY" } },
    ] satisfies readonly Unrestored[];
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);
    const apply = vi.fn<ProofEffects["apply"]>();
    const commands = createFakeRecordCommands({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue(projectionWriting(file.value, "projection")),
    });

    const commandsDone = await runRecordCommands({
      queries: queryWith({ join: vi.fn<PathPort["join"]>().mockReturnValue(file.value) }),
      effects: { apply, undo },
      commands,
      repoRoot: repoRoot.value,
      writes: [{ kind: "file-created", path: written }],
      written: [settings.value],
    });

    expect(commandsDone).toEqual({
      outcome: "failed",
      error: { kind: "unplaceable-path", file: file.value, unrestored, removedByVersionOne: [] },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("undoes what was written, the record command's attempt included, when applying its files stops", async () => {
    const debtPath = createAbsoluteRoot("/repo/hone-records/debt/loop-keyword.json");
    assert(debtPath.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const configJson = createAbsoluteRoot("/repo/hone.config.json");
    assert(configJson.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(debtFile.outcome === "ok");
    const commands = createFakeRecordCommands({
      project: vi
        .fn<RecordCommands["project"]>()
        .mockResolvedValue(projectionWriting(debtFile.value, "new")),
    });
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);

    const commandsDone = await runRecordCommands({
      queries: queryWith({
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: "old" }),
        kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("file"),
        join: vi.fn<PathPort["join"]>().mockReturnValueOnce(debtPath.value),
      }),
      effects: {
        apply: vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
          outcome: "stopped",
          settled: [],
          stopped: {
            effect: { kind: "replace-file", path: debtPath.value, text: "new", original: "old" },
            outcome: "failed",
            detail: "EPERM",
          },
        }),
        undo,
      },
      commands,
      repoRoot: repoRoot.value,
      writes: [{ kind: "file-created", path: configJson.value }],
      written: [],
    });

    const undone = undo.mock.calls;
    expect(commandsDone).toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: { kind: "unwritable", path: debtPath.value, detail: "EPERM" },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect(undone).toEqual([
      [
        {
          writes: [
            { kind: "file-replaced", path: debtPath.value, original: "old" },
            { kind: "file-created", path: configJson.value },
          ],
        },
      ],
    ]);
  });
});
