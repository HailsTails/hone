import { assert, describe, expect, it, vi } from "vitest";

import type { VersionOneContent } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { ProofCarriedOver } from "../../ports/upgrade/proof-outcome.ts";
import { runTeamLayoutProof, type TeamLayoutProofRequest } from "./team-layout-proof.ts";

const REPO = "/repo";

const WRITTEN = "/repo/acme/rules/principles/acme.md";

const PRINCIPLES_FOLDER = "/repo/acme/rules/principles";

const LAYOUT_FILE = "acme/rules/principles/acme.md";

const REMOVED_FILE = "acme/rules/ACME-1/discipline.json";

const LAYOUT_FOLDER = "acme/rules/ACME-1";

const CONFIG_FILE = "hone.config.json";

const createPlan = (request: {
  readonly file: RepoPath;
  readonly removed: RepoPath;
  readonly folder: RepoPath;
}): TeamLayoutProofRequest["plan"] => ({
  files: [{ file: request.file, text: "# acme\n" }],
  removed: [request.removed],
  folders: [request.folder],
});

const CARRIED = {
  replaced: [],
  removed: { files: [], folders: [] },
  records: [],
  drops: [],
  commandsDone: {
    removedCarried: [],
    recordedDebt: [],
    prunedDebt: [],
    prunedRecords: [],
    recountedDebt: [],
    prunedExcludes: [],
    projected: [],
  },
} satisfies Omit<ProofCarriedOver, "written">;

const VERSION_ONE: VersionOneContent = {
  clauses: createMemberClauseIndex({ members: [] }),
  clauseChecks: createMemberClauseIndex({ members: [] }),
  held: {
    outcome: "ok",
    value: { checks: [], clauseChecks: createMemberClauseIndex({ members: [] }) },
  },
};

const createLayoutCreated = (written: AbsolutePath) =>
  ({
    outcome: "all-applied",
    settled: [
      { effect: { kind: "create-file", path: written, text: "# acme\n" }, outcome: "applied" },
    ],
  }) as const;

const createQueries = (request: {
  readonly written: AbsolutePath;
  readonly principlesFolder: AbsolutePath;
}): TeamLayoutProofRequest["queries"] => ({
  fileText: {
    read: vi.fn<FileTextPort["read"]>(),
    exists: vi.fn<FileTextPort["exists"]>(),
  },
  entryKind: {
    kindOf: vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory"),
  },
  path: {
    join: vi.fn<PathPort["join"]>().mockReturnValueOnce(request.written),
    relative: vi.fn<PathPort["relative"]>(),
    directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(request.principlesFolder),
  },
});

describe("runTeamLayoutProof", () => {
  it("writes the team layout, reads the teams after writing it, proves over them, and names the layout first among the files written", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const written = createAbsoluteRoot(WRITTEN);
    assert(written.outcome === "ok");
    const principlesFolder = createAbsoluteRoot(PRINCIPLES_FOLDER);
    assert(principlesFolder.outcome === "ok");
    const file = createRepoPath(LAYOUT_FILE);
    assert(file.outcome === "ok");
    const removed = createRepoPath(REMOVED_FILE);
    assert(removed.outcome === "ok");
    const folder = createRepoPath(LAYOUT_FOLDER);
    assert(folder.outcome === "ok");
    const config = createRepoPath(CONFIG_FILE);
    assert(config.outcome === "ok");
    const carried = { ...CARRIED, written: [config.value] };
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(createLayoutCreated(written.value));
    const undo = vi.fn<ProofEffects["undo"]>();
    const runProof = vi
      .fn<TeamLayoutProofRequest["runProof"]>()
      .mockResolvedValue({ outcome: "ok", value: carried });

    const proven = await runTeamLayoutProof({
      queries: createQueries({ written: written.value, principlesFolder: principlesFolder.value }),
      effects: { apply, undo },
      repoRoot: repo.value,
      plan: createPlan({ file: file.value, removed: removed.value, folder: folder.value }),
      readVersionOneAfterWriting: () => ({ outcome: "ok", value: VERSION_ONE }),
      runProof,
    });

    expect(proven).toEqual({
      outcome: "ok",
      value: { ...CARRIED, written: [LAYOUT_FILE, CONFIG_FILE] },
    });
  });

  it("writes the layout files in one apply and proves over the teams read after writing them, undoing nothing", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const written = createAbsoluteRoot(WRITTEN);
    assert(written.outcome === "ok");
    const principlesFolder = createAbsoluteRoot(PRINCIPLES_FOLDER);
    assert(principlesFolder.outcome === "ok");
    const file = createRepoPath(LAYOUT_FILE);
    assert(file.outcome === "ok");
    const removed = createRepoPath(REMOVED_FILE);
    assert(removed.outcome === "ok");
    const folder = createRepoPath(LAYOUT_FOLDER);
    assert(folder.outcome === "ok");
    const config = createRepoPath(CONFIG_FILE);
    assert(config.outcome === "ok");
    const carried = { ...CARRIED, written: [config.value] };
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(createLayoutCreated(written.value));
    const undo = vi.fn<ProofEffects["undo"]>();
    const runProof = vi
      .fn<TeamLayoutProofRequest["runProof"]>()
      .mockResolvedValue({ outcome: "ok", value: carried });

    await runTeamLayoutProof({
      queries: createQueries({ written: written.value, principlesFolder: principlesFolder.value }),
      effects: { apply, undo },
      repoRoot: repo.value,
      plan: createPlan({ file: file.value, removed: removed.value, folder: folder.value }),
      readVersionOneAfterWriting: () => ({ outcome: "ok", value: VERSION_ONE }),
      runProof,
    });

    const [proofCall] = runProof.mock.calls;
    assert.isDefined(proofCall);
    const [proved] = proofCall;

    expect(apply.mock.calls).toEqual([
      [{ effects: [{ kind: "create-file", path: written.value, text: "# acme\n" }] }],
    ]);
    expect(proved).toBe(VERSION_ONE);
    expect(undo).not.toHaveBeenCalled();
  });

  it("undoes what it wrote and refuses with the load failure, naming what it could not restore, when the teams cannot be read after writing", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const written = createAbsoluteRoot(WRITTEN);
    assert(written.outcome === "ok");
    const principlesFolder = createAbsoluteRoot(PRINCIPLES_FOLDER);
    assert(principlesFolder.outcome === "ok");
    const file = createRepoPath(LAYOUT_FILE);
    assert(file.outcome === "ok");
    const removed = createRepoPath(REMOVED_FILE);
    assert(removed.outcome === "ok");
    const folder = createRepoPath(LAYOUT_FOLDER);
    assert(folder.outcome === "ok");
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([
      {
        written: "file-created",
        path: written.value,
        detail: { kind: "undo-failed", detail: "EBUSY" },
      },
    ]);
    const runProof = vi.fn<TeamLayoutProofRequest["runProof"]>();
    const loadFailure = { kind: "rule-set-not-upgraded", path: "/repo/acme" } as const;

    const proven = await runTeamLayoutProof({
      queries: createQueries({ written: written.value, principlesFolder: principlesFolder.value }),
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(createLayoutCreated(written.value)),
        undo,
      },
      repoRoot: repo.value,
      plan: createPlan({ file: file.value, removed: removed.value, folder: folder.value }),
      readVersionOneAfterWriting: () => ({ outcome: "failed", error: loadFailure }),
      runProof,
    });

    expect(proven).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "team-layout-unreadable",
          failure: loadFailure,
          unrestored: [
            {
              written: "file-created",
              path: written.value,
              detail: { kind: "undo-failed", detail: "EBUSY" },
            },
          ],
          removedByVersionOne: [],
        },
      },
    });
    expect([undo.mock.calls, runProof.mock.calls]).toEqual([
      [[{ writes: [{ kind: "file-created", path: written.value }] }]],
      [],
    ]);
  });

  it("undoes what it wrote and refuses with the proof's refusal when the proof refuses", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const written = createAbsoluteRoot(WRITTEN);
    assert(written.outcome === "ok");
    const principlesFolder = createAbsoluteRoot(PRINCIPLES_FOLDER);
    assert(principlesFolder.outcome === "ok");
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);
    const file = createRepoPath(LAYOUT_FILE);
    assert(file.outcome === "ok");
    const removed = createRepoPath(REMOVED_FILE);
    assert(removed.outcome === "ok");
    const folder = createRepoPath(LAYOUT_FOLDER);
    assert(folder.outcome === "ok");
    const config = createRepoPath(CONFIG_FILE);
    assert(config.outcome === "ok");

    const proven = await runTeamLayoutProof({
      queries: createQueries({ written: written.value, principlesFolder: principlesFolder.value }),
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(createLayoutCreated(written.value)),
        undo,
      },
      repoRoot: repo.value,
      plan: createPlan({ file: file.value, removed: removed.value, folder: folder.value }),
      readVersionOneAfterWriting: () => ({ outcome: "ok", value: VERSION_ONE }),
      runProof: vi.fn<TeamLayoutProofRequest["runProof"]>().mockResolvedValue({
        outcome: "failed",
        error: {
          kind: "unplaceable-path",
          file: config.value,
          unrestored: [],
          removedByVersionOne: [],
        },
      }),
    });

    expect(proven).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "unplaceable-path",
          file: CONFIG_FILE,
          unrestored: [],
          removedByVersionOne: [],
        },
      },
    });
    expect(undo.mock.calls).toEqual([
      [{ writes: [{ kind: "file-created", path: written.value }] }],
    ]);
  });

  it("refuses before writing or proving when a file of the layout already exists", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const written = createAbsoluteRoot(WRITTEN);
    assert(written.outcome === "ok");
    const file = createRepoPath(LAYOUT_FILE);
    assert(file.outcome === "ok");
    const removed = createRepoPath(REMOVED_FILE);
    assert(removed.outcome === "ok");
    const folder = createRepoPath(LAYOUT_FOLDER);
    assert(folder.outcome === "ok");
    const apply = vi.fn<ProofEffects["apply"]>();
    const runProof = vi.fn<TeamLayoutProofRequest["runProof"]>();

    const proven = await runTeamLayoutProof({
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("file") },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(written.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: repo.value,
      plan: createPlan({ file: file.value, removed: removed.value, folder: folder.value }),
      readVersionOneAfterWriting: () => ({ outcome: "ok", value: VERSION_ONE }),
      runProof,
    });

    expect(proven).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "write-refused",
          failure: { kind: "path-already-exists", path: written.value },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
    });
    expect([apply.mock.calls, runProof.mock.calls]).toEqual([[], []]);
  });
});
