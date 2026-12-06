import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { RuleSetCatalogue } from "../../../domain/settings/check-choices.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { ProofCarriedOver } from "../../ports/upgrade/proof-outcome.ts";
import { provenWithTeamLayout, type TeamLayoutProofRequest } from "./team-layout-proof.ts";

const ACME_MD = "acme/rules/principles/acme.md";

const DISCIPLINE_JSON = "acme/rules/ACME-1/discipline.json";

const ACME_1 = "acme/rules/ACME-1";

const HONE_CONFIG_JSON = "hone.config.json";

const REPO = absoluteRootOf("/repo");

const WRITTEN = absoluteRootOf("/repo/acme/rules/principles/acme.md");

const PRINCIPLES_FOLDER = absoluteRootOf("/repo/acme/rules/principles");

const createPlan = (paths: {
  readonly acmeMd: RepoPath;
  readonly disciplineJson: RepoPath;
  readonly acme1: RepoPath;
}) => {
  const plan = {
    files: [{ file: paths.acmeMd, text: "# acme\n" }],
    removed: [paths.disciplineJson],
    folders: [paths.acme1],
  };
  return plan;
};

const createCarried = (paths: { readonly honeConfigJson: RepoPath }) => {
  const carried: ProofCarriedOver = {
    written: [paths.honeConfigJson],
    replaced: [],
    removed: { files: [], folders: [] },
    records: [],
    commandsDone: {
      removedCarried: [],
      recordedDebt: [],
      prunedDebt: [],
      prunedRecords: [],
      recountedDebt: [],
      projected: [],
    },
  };
  return carried;
};

const CATALOGUES: readonly RuleSetCatalogue[] = [];

const LAYOUT_CREATED = {
  outcome: "all-applied",
  settled: [
    { effect: { kind: "create-file", path: WRITTEN, text: "# acme\n" }, outcome: "applied" },
  ],
} as const;

describe("provenWithTeamLayout", () => {
  it("writes the team layout, reads the catalogues after writing it, proves over them, and names the layout first among the files written", async () => {
    const paths = everyOk({
      entries: [ACME_MD, DISCIPLINE_JSON, ACME_1, HONE_CONFIG_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [acmeMd, disciplineJson, acme1, honeConfigJson] = paths.value;

    const carried = createCarried({ honeConfigJson });

    const plan = createPlan({ acmeMd, disciplineJson, acme1 });

    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(LAYOUT_CREATED);
    const undo = vi.fn<ProofEffects["undo"]>();
    const proofOf = vi
      .fn<TeamLayoutProofRequest["proofOf"]>()
      .mockResolvedValue({ outcome: "ok", value: carried });

    const proven = await provenWithTeamLayout({
      queries: {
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
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(WRITTEN),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(PRINCIPLES_FOLDER),
        },
      },
      effects: { apply, undo },
      repoRoot: REPO,
      plan,
      cataloguesAfterWriting: () => ({ outcome: "ok", value: CATALOGUES }),
      proofOf,
    });

    expect(proven).toEqual({
      outcome: "ok",
      value: { ...carried, written: ["acme/rules/principles/acme.md", "hone.config.json"] },
    });
    expect([apply.mock.calls, proofOf.mock.calls]).toEqual([
      [[{ effects: [{ kind: "create-file", path: WRITTEN, text: "# acme\n" }] }]],
      [[CATALOGUES]],
    ]);
    expect(undo).not.toHaveBeenCalled();
  });

  it("undoes what it wrote and refuses with the load failure, naming what it could not restore, when the catalogues cannot be read after writing", async () => {
    const paths = everyOk({
      entries: [ACME_MD, DISCIPLINE_JSON, ACME_1] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [acmeMd, disciplineJson, acme1] = paths.value;

    const plan = createPlan({ acmeMd, disciplineJson, acme1 });

    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: WRITTEN, detail: "EBUSY" }]);
    const proofOf = vi.fn<TeamLayoutProofRequest["proofOf"]>();

    const proven = await provenWithTeamLayout({
      queries: {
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
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(WRITTEN),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(PRINCIPLES_FOLDER),
        },
      },
      effects: {
        apply: vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(LAYOUT_CREATED),
        undo,
      },
      repoRoot: REPO,
      plan,
      cataloguesAfterWriting: () => ({
        outcome: "failed",
        error: { kind: "rule-set-not-upgraded", path: "/repo/acme" },
      }),
      proofOf,
    });

    expect(proven).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "team-layout-unreadable",
          failure: { kind: "rule-set-not-upgraded", path: "/repo/acme" },
          unrestored: [{ written: "file-created", path: WRITTEN, detail: "EBUSY" }],
          removedByVersionOne: [],
        },
      },
    });
    expect([undo.mock.calls, proofOf.mock.calls]).toEqual([
      [[{ writes: [{ kind: "file-created", path: WRITTEN }] }]],
      [],
    ]);
  });

  it("undoes what it wrote and refuses with the proof's refusal when the proof refuses", async () => {
    const paths = everyOk({
      entries: ["hone.config.json", ACME_MD, DISCIPLINE_JSON, ACME_1] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeConfigJson, acmeMd, disciplineJson, acme1] = paths.value;

    const plan = createPlan({ acmeMd, disciplineJson, acme1 });

    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);

    const proven = await provenWithTeamLayout({
      queries: {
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
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(WRITTEN),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(PRINCIPLES_FOLDER),
        },
      },
      effects: {
        apply: vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(LAYOUT_CREATED),
        undo,
      },
      repoRoot: REPO,
      plan,
      cataloguesAfterWriting: () => ({ outcome: "ok", value: CATALOGUES }),
      proofOf: vi.fn<TeamLayoutProofRequest["proofOf"]>().mockResolvedValue({
        outcome: "failed",
        error: {
          kind: "unplaceable-path",
          file: honeConfigJson,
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
          file: honeConfigJson,
          unrestored: [],
          removedByVersionOne: [],
        },
      },
    });
    expect(undo.mock.calls).toEqual([[{ writes: [{ kind: "file-created", path: WRITTEN }] }]]);
  });

  it("refuses before writing or proving when a file of the layout already exists", async () => {
    const paths = everyOk({
      entries: [ACME_MD, DISCIPLINE_JSON, ACME_1] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [acmeMd, disciplineJson, acme1] = paths.value;

    const plan = createPlan({ acmeMd, disciplineJson, acme1 });

    const apply = vi.fn<ProofEffects["apply"]>();
    const proofOf = vi.fn<TeamLayoutProofRequest["proofOf"]>();

    const proven = await provenWithTeamLayout({
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("file") },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(WRITTEN),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: REPO,
      plan,
      cataloguesAfterWriting: () => ({ outcome: "ok", value: CATALOGUES }),
      proofOf,
    });

    expect(proven).toEqual({
      outcome: "failed",
      error: {
        stopped: "refused",
        failure: {
          kind: "write-refused",
          failure: { kind: "path-already-exists", path: WRITTEN },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
    });
    expect([apply.mock.calls, proofOf.mock.calls]).toEqual([[], []]);
  });
});
