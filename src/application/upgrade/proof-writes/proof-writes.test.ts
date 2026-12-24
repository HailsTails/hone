import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createAbsoluteRoot(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFolder = createAbsoluteRoot(DEBT_FOLDER);
    assert(debtFolder.outcome === "ok");
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");
    const packageConfig = createAbsoluteRoot("/repo/packages/a/eslint.config.mjs");
    assert(packageConfig.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const rewrittenConfig = { path: config.value, text: "rewritten config" };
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
      .mockReturnValueOnce(debtFolder.value)
      .mockReturnValueOnce(recordsFolder.value)
      .mockReturnValueOnce(repo.value);

    const effects = proofWriteEffectsOf({
      queries: { fileText: { read }, entryKind: { kindOf }, path: { directoryOf } },
      files: [debtFile],
      replacements: [rewrittenConfig, rewrittenPackageConfig],
    });

    expect(effects).toEqual({
      outcome: "ok",
      value: [
        { kind: "create-directory", path: recordsFolder.value },
        { kind: "create-directory", path: debtFolder.value },
        { kind: "create-file", path: debtFile.path, text: "debt text" },
        {
          kind: "replace-file",
          path: config.value,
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
      [{ path: debtFolder.value }],
      [{ path: recordsFolder.value }],
      [{ path: repo.value }],
    ]);
    expect(read.mock.calls).toEqual([[{ path: config.value }], [{ path: packageConfig.value }]]);
  });

  it("creates no folder that already exists", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const kindOf = vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory");

    const effects = proofWriteEffectsOf({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>() },
        entryKind: { kindOf },
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(repo.value) },
      },
      files: [{ path: projectionFile.value, text: "projection" }],
      replacements: [],
    });

    expect(effects).toEqual({
      outcome: "ok",
      value: [{ kind: "create-file", path: projectionFile.value, text: "projection" }],
    });
    expect(kindOf.mock.calls).toEqual([[{ path: projectionFile.value }], [{ path: repo.value }]]);
  });

  it("refuses a planned file that already exists, reading nothing", () => {
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const rewrittenConfig = { path: config.value, text: "rewritten config" };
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
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const rewrittenConfig = { path: config.value, text: "rewritten config" };

    const effects = proofWriteEffectsOf({
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "unreadable", path: config.value, detail: "ENOENT" },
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
      error: { kind: "replaced-file-unreadable", path: config.value, detail: "ENOENT" },
    });
  });
});

describe("proofWritesAppliedOf", () => {
  it("records each applied effect as the write it made", () => {
    const recordsFolder = createAbsoluteRoot(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFolder = createAbsoluteRoot(DEBT_FOLDER);
    assert(debtFolder.outcome === "ok");
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };

    const applied = proofWritesAppliedOf({
      applied: {
        outcome: "all-applied",
        settled: [
          { effect: { kind: "create-directory", path: recordsFolder.value }, outcome: "applied" },
          { effect: { kind: "create-directory", path: debtFolder.value }, outcome: "applied" },
          {
            effect: { kind: "create-file", path: debtFile.path, text: "debt text" },
            outcome: "applied",
          },
          {
            effect: {
              kind: "replace-file",
              path: config.value,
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
      writes: createWritten({
        recordsFolder: recordsFolder.value,
        debtFolder: debtFolder.value,
        debtFile,
        config: config.value,
      }),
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createAbsoluteRoot(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFolder = createAbsoluteRoot(DEBT_FOLDER);
    assert(debtFolder.outcome === "ok");
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const stopped = createStopped({
      recordsFolder: recordsFolder.value,
      debtFile,
      config: config.value,
      debtFolder: debtFolder.value,
    });

    const applied = proofWritesAppliedOf({
      applied: {
        outcome: "stopped",
        settled: [{ effect: { kind: "create-directory", path: repo.value }, outcome: "applied" }],
        stopped,
      },
    });

    expect(applied).toEqual({
      outcome: "stopped",
      failure,
      attempted: [{ kind: "directory-created", path: repo.value }, ...attempted],
    });
  });
});

describe("proofWritesAppliedOf on a removal", () => {
  it("records a removed file with its original, so undoing it puts the file back", () => {
    const debtFolder = createAbsoluteRoot(DEBT_FOLDER);
    assert(debtFolder.outcome === "ok");
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");

    const applied = proofWritesAppliedOf({
      applied: {
        outcome: "all-applied",
        settled: [
          {
            effect: {
              kind: "remove-restorable-file",
              path: config.value,
              original: ORIGINAL_CONFIG,
            },
            outcome: "applied",
          },
          {
            effect: { kind: "remove-directory-if-empty", path: debtFolder.value },
            outcome: "applied",
          },
        ],
      },
    });

    expect(applied).toEqual({
      outcome: "written",
      writes: [{ kind: "file-removed", path: config.value, original: ORIGINAL_CONFIG }],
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
    const recordsFolder = createAbsoluteRoot(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFolder = createAbsoluteRoot(DEBT_FOLDER);
    assert(debtFolder.outcome === "ok");
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: debtFile.path, detail: "EBUSY" }]);

    const rolledBack = rolledBackWrites({
      effects: { undo },
      writes: createWritten({
        recordsFolder: recordsFolder.value,
        debtFolder: debtFolder.value,
        debtFile,
        config: config.value,
      }),
    });

    expect(rolledBack).toEqual([{ written: "file-created", path: debtFile.path, detail: "EBUSY" }]);
    expect(undo.mock.calls).toEqual([
      [
        {
          writes: [
            { kind: "file-replaced", path: config.value, original: ORIGINAL_CONFIG },
            { kind: "file-created", path: debtFile.path },
            { kind: "directory-created", path: debtFolder.value },
            { kind: "directory-created", path: recordsFolder.value },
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
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const restoreFile = createAbsoluteRoot(RESTORE_FILE);
    assert(restoreFile.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: restoreFile.value, detail: "EBUSY" }]);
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
      writes: [{ kind: "file-created", path: restoreFile.value }],
      refusal,
    });

    expect(restored).toEqual({
      ...refusal,
      unrestored: [earlier, { written: "file-created", path: restoreFile.value, detail: "EBUSY" }],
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const previousProjection = createAbsoluteRoot("/repo/hone.eslint.ts");
    assert(previousProjection.outcome === "ok");
    const removal = {
      kind: "remove-restorable-file",
      path: previousProjection.value,
      original: "export default [];",
    } as const;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "all-applied",
      settled: [
        { effect: removal, outcome: "applied" },
        {
          effect: { kind: "create-file", path: projectionFile.value, text: "projection" },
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
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(repo.value) },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      files: [{ path: projectionFile.value, text: "projection" }],
      replacements: [],
      following: [removal],
    });

    expect(written).toEqual({
      outcome: "ok",
      value: [
        { kind: "file-removed", path: previousProjection.value, original: "export default [];" },
        { kind: "file-created", path: projectionFile.value },
      ],
    });
    expect(apply.mock.calls).toEqual([
      [
        {
          effects: [
            { kind: "create-file", path: projectionFile.value, text: "projection" },
            removal,
          ],
        },
      ],
    ]);
  });

  it("undoes what it wrote when an effect stops it, naming what it could not restore", () => {
    const recordsFolder = createAbsoluteRoot(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFolder = createAbsoluteRoot(DEBT_FOLDER);
    assert(debtFolder.outcome === "ok");
    const debtFilePath = createAbsoluteRoot(DEBT_FILE);
    assert(debtFilePath.outcome === "ok");
    const debtFile = { path: debtFilePath.value, text: "debt text" };
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "stopped",
      settled: [
        { effect: { kind: "create-directory", path: debtFolder.value }, outcome: "applied" },
      ],
      stopped: {
        effect: { kind: "create-file", path: debtFile.path, text: "debt text" },
        outcome: "failed",
        detail: "ENOSPC",
      },
    });
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([
        { written: "directory-created", path: debtFolder.value, detail: "EBUSY" },
      ]);
    const kindOf = vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory");
    const directoryOf = vi
      .fn<PathPort["directoryOf"]>()
      .mockReturnValueOnce(debtFolder.value)
      .mockReturnValueOnce(recordsFolder.value);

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
        unrestored: [{ written: "directory-created", path: debtFolder.value, detail: "EBUSY" }],
      },
    });
    expect(undo.mock.calls).toEqual([
      [{ writes: [{ kind: "directory-created", path: debtFolder.value }] }],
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
