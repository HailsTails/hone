import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { ProofRefusal, Unrestored } from "../../ports/upgrade/proof-outcome.ts";
import {
  type PlannedFile,
  type ProofWrites,
  proofWriteEffectsOf,
  proofWritesAppliedOf,
  restoredAfterRefusal,
  rolledBackWrites,
  writtenProofFiles,
} from "./proof-writes.ts";

const REPO = "/repo";

const RECORDS_FOLDER = "/repo/hone-records";

const DEBT_FOLDER = "/repo/hone-records/debt";

const DEBT_FILE = "/repo/hone-records/debt/loop-keyword.json";

const CONFIG = "/repo/eslint.config.mjs";

const PROJECTION_FILE = "/repo/hone.eslint.mjs";

const ORIGINAL_CONFIG = "original config";

const createWritten = (paths: {
  readonly recordsFolder: AbsolutePath;
  readonly debtFolder: AbsolutePath;
  readonly debtFile: PlannedFile;
  readonly config: AbsolutePath;
}): ProofWrites => [
  { kind: "directory-created", path: paths.recordsFolder },
  { kind: "directory-created", path: paths.debtFolder },
  { kind: "file-created", path: paths.debtFile.path },
  { kind: "file-replaced", path: paths.config, original: ORIGINAL_CONFIG },
];

describe("proofWriteEffectsOf", () => {
  it("creates the missing folders shallowest first, then the new files, then replaces each config with its original kept", () => {
    const built = everyOk({
      entries: [REPO, RECORDS_FOLDER, DEBT_FOLDER, DEBT_FILE, CONFIG] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [repo, recordsFolder, debtFolder, debtFilePath, config] = built.value;
    const packageConfig = createAbsoluteRoot("/repo/packages/a/eslint.config.mjs");
    assert(packageConfig.outcome === "ok");
    const debtFile = { path: debtFilePath, text: "debt text" };
    const rewrittenConfig = { path: config, text: "rewritten config" };
    const rewrittenPackageConfig = { path: packageConfig.value, text: "rewritten package config" };
    const kindOf = vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: ORIGINAL_CONFIG });
    const directoryOf = vi
      .fn<PathPort["directoryOf"]>()
      .mockReturnValueOnce(debtFolder)
      .mockReturnValueOnce(recordsFolder)
      .mockReturnValueOnce(repo);

    const effects = proofWriteEffectsOf({
      queries: { fileText: { read }, entryKind: { kindOf }, path: { directoryOf } },
      files: [debtFile],
      replacements: [rewrittenConfig, rewrittenPackageConfig],
    });

    expect(effects).toEqual({
      outcome: "ok",
      value: [
        { kind: "create-directory", path: recordsFolder },
        { kind: "create-directory", path: debtFolder },
        { kind: "create-file", path: debtFile.path, text: "debt text" },
        {
          kind: "replace-file",
          path: config,
          text: "rewritten config",
          original: ORIGINAL_CONFIG,
        },
        {
          kind: "replace-file",
          path: packageConfig.value,
          text: "rewritten package config",
          original: ORIGINAL_CONFIG,
        },
      ],
    });
    expect(kindOf.mock.calls).toEqual([
      [{ path: debtFile.path }],
      [{ path: debtFolder }],
      [{ path: recordsFolder }],
      [{ path: repo }],
    ]);
    expect(read.mock.calls).toEqual([[{ path: config }], [{ path: packageConfig.value }]]);
  });

  it("creates no folder that already exists", () => {
    const built = everyOk({
      entries: [REPO, PROJECTION_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [repo, projectionFile] = built.value;
    const kindOf = vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory");

    const effects = proofWriteEffectsOf({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>() },
        entryKind: { kindOf },
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(repo) },
      },
      files: [{ path: projectionFile, text: "projection" }],
      replacements: [],
    });

    expect(effects).toEqual({
      outcome: "ok",
      value: [{ kind: "create-file", path: projectionFile, text: "projection" }],
    });
    expect(kindOf.mock.calls).toEqual([[{ path: projectionFile }], [{ path: repo }]]);
  });

  it("refuses a planned file that already exists, reading nothing", () => {
    const built = everyOk({ entries: [DEBT_FILE, CONFIG] as const, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [debtFilePath, config] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };
    const rewrittenConfig = { path: config, text: "rewritten config" };
    const read = vi.fn<FileTextPort["read"]>();

    const effects = proofWriteEffectsOf({
      queries: {
        fileText: { read },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("file") },
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>() },
      },
      files: [debtFile],
      replacements: [rewrittenConfig],
    });

    expect(effects).toEqual({
      outcome: "failed",
      error: { kind: "path-already-exists", path: debtFile.path },
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses a file it would replace that cannot be read", () => {
    const built = everyOk({ entries: [DEBT_FILE, CONFIG] as const, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [debtFilePath, config] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };
    const rewrittenConfig = { path: config, text: "rewritten config" };

    const effects = proofWriteEffectsOf({
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: config, detail: "ENOENT" },
          }),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("absent") },
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>() },
      },
      files: [debtFile],
      replacements: [rewrittenConfig],
    });

    expect(effects).toEqual({
      outcome: "failed",
      error: { kind: "replaced-file-unreadable", path: config, detail: "ENOENT" },
    });
  });
});

describe("proofWritesAppliedOf", () => {
  it("records each applied effect as the write it made", () => {
    const built = everyOk({
      entries: [RECORDS_FOLDER, DEBT_FOLDER, DEBT_FILE, CONFIG] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [recordsFolder, debtFolder, debtFilePath, config] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };

    const applied = proofWritesAppliedOf({
      applied: {
        outcome: "all-applied",
        settled: [
          { effect: { kind: "create-directory", path: recordsFolder }, outcome: "applied" },
          { effect: { kind: "create-directory", path: debtFolder }, outcome: "applied" },
          {
            effect: { kind: "create-file", path: debtFile.path, text: "debt text" },
            outcome: "applied",
          },
          {
            effect: {
              kind: "replace-file",
              path: config,
              text: "rewritten config",
              original: ORIGINAL_CONFIG,
            },
            outcome: "applied",
          },
        ],
      },
    });

    expect(applied).toEqual({
      outcome: "written",
      writes: createWritten({ recordsFolder, debtFolder, debtFile, config }),
    });
  });

  it.each([
    {
      name: "a folder that cannot be created",
      createStopped: (paths: { readonly recordsFolder: AbsolutePath }) =>
        ({
          effect: { kind: "create-directory", path: paths.recordsFolder },
          outcome: "failed",
          detail: "EACCES",
        }) as const,
      failure: { kind: "directory-uncreatable", path: RECORDS_FOLDER, detail: "EACCES" },
      attempted: [],
    },
    {
      name: "a file that cannot be created",
      createStopped: (paths: { readonly debtFile: PlannedFile }) =>
        ({
          effect: { kind: "create-file", path: paths.debtFile.path, text: "debt text" },
          outcome: "failed",
          detail: "ENOSPC",
        }) as const,
      failure: { kind: "unwritable", path: DEBT_FILE, detail: "ENOSPC" },
      attempted: [],
    },
    {
      name: "a name taken after the check, a link included",
      createStopped: (paths: { readonly debtFile: PlannedFile }) =>
        ({
          effect: { kind: "create-file", path: paths.debtFile.path, text: "debt text" },
          outcome: "already-exists",
          detail: "it already exists",
        }) as const,
      failure: { kind: "path-already-exists", path: DEBT_FILE },
      attempted: [],
    },
    {
      name: "a config that cannot be rewritten, counted as attempted so its original is restored",
      createStopped: (paths: { readonly config: AbsolutePath }) =>
        ({
          effect: {
            kind: "replace-file",
            path: paths.config,
            text: "rewritten config",
            original: ORIGINAL_CONFIG,
          },
          outcome: "failed",
          detail: "EPERM",
        }) as const,
      failure: { kind: "unwritable", path: CONFIG, detail: "EPERM" },
      attempted: [{ kind: "file-replaced", path: CONFIG, original: ORIGINAL_CONFIG }],
    },
    {
      name: "a file that cannot be removed",
      createStopped: (paths: { readonly config: AbsolutePath }) =>
        ({
          effect: { kind: "remove-restorable-file", path: paths.config, original: ORIGINAL_CONFIG },
          outcome: "failed",
          detail: "EBUSY",
        }) as const,
      failure: { kind: "unremovable", path: CONFIG, detail: "EBUSY" },
      attempted: [],
    },
    {
      name: "a file that cannot be removed for good",
      createStopped: (paths: { readonly config: AbsolutePath }) =>
        ({
          effect: { kind: "remove-file", path: paths.config },
          outcome: "failed",
          detail: "EBUSY",
        }) as const,
      failure: { kind: "unremovable", path: CONFIG, detail: "EBUSY" },
      attempted: [],
    },
    {
      name: "a folder that cannot be removed",
      createStopped: (paths: { readonly debtFolder: AbsolutePath }) =>
        ({
          effect: { kind: "remove-directory-if-empty", path: paths.debtFolder },
          outcome: "failed",
          detail: "EBUSY",
        }) as const,
      failure: { kind: "unremovable", path: DEBT_FOLDER, detail: "EBUSY" },
      attempted: [],
    },
  ] as const)("stops at $name", ({ createStopped, failure, attempted }) => {
    const built = everyOk({
      entries: [REPO, RECORDS_FOLDER, DEBT_FOLDER, DEBT_FILE, CONFIG] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [repo, recordsFolder, debtFolder, debtFilePath, config] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };
    const stopped = createStopped({ recordsFolder, debtFile, config, debtFolder });

    const applied = proofWritesAppliedOf({
      applied: {
        outcome: "stopped",
        settled: [{ effect: { kind: "create-directory", path: repo }, outcome: "applied" }],
        stopped,
      },
    });

    expect(applied).toEqual({
      outcome: "stopped",
      failure,
      attempted: [{ kind: "directory-created", path: repo }, ...attempted],
    });
  });
});

describe("proofWritesAppliedOf on a removal", () => {
  it("records a removed file with its original, so undoing it puts the file back", () => {
    const built = everyOk({ entries: [DEBT_FOLDER, CONFIG] as const, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [debtFolder, config] = built.value;

    const applied = proofWritesAppliedOf({
      applied: {
        outcome: "all-applied",
        settled: [
          {
            effect: {
              kind: "remove-restorable-file",
              path: config,
              original: ORIGINAL_CONFIG,
            },
            outcome: "applied",
          },
          {
            effect: { kind: "remove-directory-if-empty", path: debtFolder },
            outcome: "applied",
          },
        ],
      },
    });

    expect(applied).toEqual({
      outcome: "written",
      writes: [{ kind: "file-removed", path: config, original: ORIGINAL_CONFIG }],
    });
  });

  it("records nothing for a final removal, since it cannot be undone", () => {
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");

    const applied = proofWritesAppliedOf({
      applied: {
        outcome: "all-applied",
        settled: [{ effect: { kind: "remove-file", path: config.value }, outcome: "applied" }],
      },
    });

    expect(applied).toEqual({ outcome: "written", writes: [] });
  });
});

describe("rolledBackWrites", () => {
  it("undoes the writes in reverse: the config's original bytes, the created file, then the created folders deepest first", () => {
    const built = everyOk({
      entries: [RECORDS_FOLDER, DEBT_FOLDER, DEBT_FILE, CONFIG] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [recordsFolder, debtFolder, debtFilePath, config] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: debtFile.path, detail: "EBUSY" }]);

    const rolledBack = rolledBackWrites({
      effects: { undo },
      writes: createWritten({ recordsFolder, debtFolder, debtFile, config }),
    });

    expect(rolledBack).toEqual([{ written: "file-created", path: debtFile.path, detail: "EBUSY" }]);
    expect(undo.mock.calls).toEqual([
      [
        {
          writes: [
            { kind: "file-replaced", path: config, original: ORIGINAL_CONFIG },
            { kind: "file-created", path: debtFile.path },
            { kind: "directory-created", path: debtFolder },
            { kind: "directory-created", path: recordsFolder },
          ],
        },
      ],
    ]);
  });
});

const RESTORE_FILE = "/repo/acme/rules/principles/acme.md";

describe("restoredAfterRefusal", () => {
  it("keeps the failed restoration on an oracle refusal", () => {
    const restoreFile = createAbsoluteRoot(RESTORE_FILE);
    assert(restoreFile.outcome === "ok");
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: restoreFile.value, detail: "EBUSY" }]);

    const restored = restoredAfterRefusal({
      effects: { undo },
      writes: [{ kind: "file-created", path: restoreFile.value }],
      refusal: {
        kind: "oracle-failed",
        failure: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
        unrestored: [],
        removedByVersionOne: [],
      },
    });

    expect(restored).toEqual({
      kind: "oracle-failed",
      failure: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
      unrestored: [{ written: "file-created", path: restoreFile.value, detail: "EBUSY" }],
      removedByVersionOne: [],
    });
    expect(undo.mock.calls).toEqual([
      [{ writes: [{ kind: "file-created", path: restoreFile.value }] }],
    ]);
  });

  it("keeps earlier failed restorations when another undo fails", () => {
    const built = everyOk({
      entries: [DEBT_FILE, RESTORE_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [debtFilePath, restoreFile] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: restoreFile, detail: "EBUSY" }]);
    const earlier = {
      written: "file-replaced",
      path: debtFile.path,
      detail: "EPERM",
    } satisfies Unrestored;
    const refusal = {
      kind: "record-command-failed",
      command: "prune-debt",
      failure: {
        kind: "run-failed",
        failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
      },
      unrestored: [earlier],
      removedByVersionOne: [],
    } satisfies ProofRefusal;

    const restored = restoredAfterRefusal({
      effects: { undo },
      writes: [{ kind: "file-created", path: restoreFile }],
      refusal,
    });

    expect(restored).toEqual({
      ...refusal,
      unrestored: [earlier, { written: "file-created", path: restoreFile, detail: "EBUSY" }],
    });
  });

  it("restores nothing after a removal failed, since the proof had already passed", () => {
    const restoreFile = createAbsoluteRoot(RESTORE_FILE);
    assert(restoreFile.outcome === "ok");
    const undo = vi.fn<ProofEffects["undo"]>();
    const refusal = {
      kind: "removal-failed",
      failure: {
        kind: "unremovable",
        path: restoreFile.value,
        detail: "EBUSY",
        removed: { files: [], folders: [] },
      },
      remaining: [],
      written: [],
      replaced: [],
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
    } as const;

    const restored = restoredAfterRefusal({
      effects: { undo },
      writes: [{ kind: "file-created", path: restoreFile.value }],
      refusal,
    });

    expect(restored).toEqual(refusal);
    expect(undo).not.toHaveBeenCalled();
  });
});

describe("writtenProofFiles", () => {
  it("applies projection removals after writes and records both for rollback", () => {
    const built = everyOk({
      entries: [REPO, PROJECTION_FILE, "/repo/hone.eslint.ts"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [repo, projectionFile, previousProjection] = built.value;
    const removal = {
      kind: "remove-restorable-file",
      path: previousProjection,
      original: "export default [];",
    } as const;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "all-applied",
      settled: [
        { effect: removal, outcome: "applied" },
        {
          effect: { kind: "create-file", path: projectionFile, text: "projection" },
          outcome: "applied",
        },
      ],
    });
    const kindOf = vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory");

    const written = writtenProofFiles({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>() },
        entryKind: { kindOf },
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(repo) },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      files: [{ path: projectionFile, text: "projection" }],
      replacements: [],
      following: [removal],
    });

    expect(written).toEqual({
      outcome: "ok",
      value: [
        { kind: "file-removed", path: previousProjection, original: "export default [];" },
        { kind: "file-created", path: projectionFile },
      ],
    });
    expect(apply.mock.calls).toEqual([
      [
        {
          effects: [{ kind: "create-file", path: projectionFile, text: "projection" }, removal],
        },
      ],
    ]);
  });

  it("undoes what it wrote when an effect stops it, naming what it could not restore", () => {
    const built = everyOk({
      entries: [RECORDS_FOLDER, DEBT_FOLDER, DEBT_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [recordsFolder, debtFolder, debtFilePath] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "stopped",
      settled: [{ effect: { kind: "create-directory", path: debtFolder }, outcome: "applied" }],
      stopped: {
        effect: { kind: "create-file", path: debtFile.path, text: "debt text" },
        outcome: "failed",
        detail: "ENOSPC",
      },
    });
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "directory-created", path: debtFolder, detail: "EBUSY" }]);
    const kindOf = vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory");
    const directoryOf = vi
      .fn<PathPort["directoryOf"]>()
      .mockReturnValueOnce(debtFolder)
      .mockReturnValueOnce(recordsFolder);

    const written = writtenProofFiles({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>() },
        entryKind: { kindOf },
        path: { directoryOf },
      },
      effects: { apply, undo },
      files: [debtFile],
      replacements: [],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        failure: { kind: "unwritable", path: debtFile.path, detail: "ENOSPC" },
        unrestored: [{ written: "directory-created", path: debtFolder, detail: "EBUSY" }],
      },
    });
    expect(undo.mock.calls).toEqual([
      [{ writes: [{ kind: "directory-created", path: debtFolder }] }],
    ]);
  });

  it("applies nothing when the plan is refused", () => {
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const apply = vi.fn<ProofEffects["apply"]>();

    const written = writtenProofFiles({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>() },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("file") },
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>() },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      files: [debtFile],
      replacements: [],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        failure: { kind: "path-already-exists", path: debtFile.path },
        unrestored: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });
});
