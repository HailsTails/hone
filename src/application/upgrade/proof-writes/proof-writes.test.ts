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
  mapAppliedToProofWrites,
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

const NO_SPACE = { kind: "parser-text", parser: "node", text: "ENOSPC" } as const;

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
            error: {
              kind: "unreadable",
              path: config,
              detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
            },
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
      error: {
        kind: "replaced-file-unreadable",
        path: config,
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });
  });
});

describe("mapAppliedToProofWrites", () => {
  it("records each applied effect as the write it made", () => {
    const built = everyOk({
      entries: [RECORDS_FOLDER, DEBT_FOLDER, DEBT_FILE, CONFIG] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [recordsFolder, debtFolder, debtFilePath, config] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };

    const applied = mapAppliedToProofWrites({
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
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        }) as const,
      failure: {
        kind: "directory-uncreatable",
        path: RECORDS_FOLDER,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
      attempted: [],
    },
    {
      name: "a file that cannot be created",
      createStopped: (paths: { readonly debtFile: PlannedFile }) =>
        ({
          effect: { kind: "create-file", path: paths.debtFile.path, text: "debt text" },
          outcome: "failed",
          detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
        }) as const,
      failure: {
        kind: "unwritable",
        path: DEBT_FILE,
        detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
      },
      attempted: [],
    },
    {
      name: "a name taken after the check, a link included",
      createStopped: (paths: { readonly debtFile: PlannedFile }) =>
        ({
          effect: { kind: "create-file", path: paths.debtFile.path, text: "debt text" },
          outcome: "already-exists",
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
          detail: { kind: "parser-text", parser: "node", text: "EPERM" },
        }) as const,
      failure: {
        kind: "unwritable",
        path: CONFIG,
        detail: { kind: "parser-text", parser: "node", text: "EPERM" },
      },
      attempted: [{ kind: "file-replaced", path: CONFIG, original: ORIGINAL_CONFIG }],
    },
    {
      name: "a file that cannot be removed",
      createStopped: (paths: { readonly config: AbsolutePath }) =>
        ({
          effect: { kind: "remove-restorable-file", path: paths.config, original: ORIGINAL_CONFIG },
          outcome: "failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        }) as const,
      failure: {
        kind: "unremovable",
        path: CONFIG,
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
      attempted: [],
    },
  ] as const)("stops at $name", ({ createStopped, failure, attempted }) => {
    const built = everyOk({
      entries: [REPO, RECORDS_FOLDER, DEBT_FILE, CONFIG] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [repo, recordsFolder, debtFilePath, config] = built.value;
    const debtFile = { path: debtFilePath, text: "debt text" };
    const stopped = createStopped({ recordsFolder, debtFile, config });

    const applied = mapAppliedToProofWrites({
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

describe("mapAppliedToProofWrites on a removal", () => {
  it("records a removed file with its original, so undoing it puts the file back", () => {
    const config = createAbsoluteRoot(CONFIG);
    assert(config.outcome === "ok");

    const applied = mapAppliedToProofWrites({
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
        ],
      },
    });

    expect(applied).toEqual({
      outcome: "written",
      writes: [{ kind: "file-removed", path: config.value, original: ORIGINAL_CONFIG }],
    });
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
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([
      {
        written: "file-created",
        path: debtFile.path,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ]);

    const rolledBack = rolledBackWrites({
      effects: { undo },
      writes: createWritten({ recordsFolder, debtFolder, debtFile, config }),
    });

    expect(rolledBack).toEqual([
      {
        written: "file-created",
        path: debtFile.path,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ]);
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
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([
      {
        written: "file-created",
        path: restoreFile.value,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ]);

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
      unrestored: [
        {
          written: "file-created",
          path: restoreFile.value,
          detail: {
            kind: "undo-failed",
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        },
      ],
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
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([
      {
        written: "file-created",
        path: restoreFile,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ]);
    const earlier = {
      written: "file-replaced",
      path: debtFile.path,
      detail: {
        kind: "undo-failed",
        detail: { kind: "parser-text", parser: "node", text: "EPERM" },
      },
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
      unrestored: [
        earlier,
        {
          written: "file-created",
          path: restoreFile,
          detail: {
            kind: "undo-failed",
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        },
      ],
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
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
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

  it("names the failure that stopped it and what it could not restore", () => {
    const built = everyOk({
      entries: [DEBT_FOLDER, DEBT_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [debtFolder, debtFile] = built.value;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "stopped",
      settled: [{ effect: { kind: "create-directory", path: debtFolder }, outcome: "applied" }],
      stopped: {
        effect: { kind: "create-file", path: debtFile, text: "debt text" },
        outcome: "failed",
        detail: NO_SPACE,
      },
    });
    const unrestored = [
      {
        written: "directory-created",
        path: debtFolder,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ] satisfies readonly Unrestored[];
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);
    const kindOf = vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("absent");
    kindOf.mockReturnValueOnce("directory");

    const written = writtenProofFiles({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>() },
        entryKind: { kindOf },
        path: { directoryOf: vi.fn<PathPort["directoryOf"]>().mockReturnValueOnce(debtFolder) },
      },
      effects: { apply, undo },
      files: [{ path: debtFile, text: "debt text" }],
      replacements: [],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        failure: { kind: "unwritable", path: debtFile, detail: NO_SPACE },
        unrestored,
      },
    });
  });

  it("undoes what it wrote when an effect stops it", () => {
    const built = everyOk({
      entries: [RECORDS_FOLDER, DEBT_FOLDER, DEBT_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [recordsFolder, debtFolder, debtFile] = built.value;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "stopped",
      settled: [{ effect: { kind: "create-directory", path: debtFolder }, outcome: "applied" }],
      stopped: {
        effect: { kind: "create-file", path: debtFile, text: "debt text" },
        outcome: "failed",
        detail: NO_SPACE,
      },
    });
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);
    const kindOf = vi
      .fn<EntryKindPort["kindOf"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("directory");
    const directoryOf = vi
      .fn<PathPort["directoryOf"]>()
      .mockReturnValueOnce(debtFolder)
      .mockReturnValueOnce(recordsFolder);

    writtenProofFiles({
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>() },
        entryKind: { kindOf },
        path: { directoryOf },
      },
      effects: { apply, undo },
      files: [{ path: debtFile, text: "debt text" }],
      replacements: [],
    });

    const undone = undo.mock.calls;

    expect(undone).toEqual([[{ writes: [{ kind: "directory-created", path: debtFolder }] }]]);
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
