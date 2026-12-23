import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { DirectoryPort } from "../../ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../../ports/file-system/directory-removal-port.ts";
import type {
  FileCreationFailure,
  FileCreationPort,
} from "../../ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../../ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import { applyEffects, applyRemovals, createProofEffects, undoWrites } from "./applied-effects.ts";

const FOLDER = "/repo/hone-records";

const FILE = "/repo/hone.config.json";

const ok = { outcome: "ok", value: undefined } as const;

describe("applyEffects", () => {
  it("applies every effect through its port, in order, and says all were applied", () => {
    const roots = everyOk({ entries: [FOLDER, FILE] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [folder, file] = roots.value;
    const create = vi.fn<DirectoryPort["create"]>().mockReturnValue(ok);
    const createNew = vi.fn<FileCreationPort["createNew"]>().mockReturnValue(ok);
    const write = vi.fn<FileTextPort["write"]>().mockReturnValue(ok);
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write },
      fileCreation: { createNew },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = applyEffects({
      ports,
      effects: [
        { kind: "create-directory", path: folder },
        { kind: "create-file", path: file, text: "settings" },
        { kind: "replace-file", path: file, text: "new", original: "old" },
        { kind: "remove-restorable-file", path: file, original: "gone" },
      ],
    });

    expect(applied).toEqual({
      outcome: "all-applied",
      settled: [
        { effect: { kind: "create-directory", path: folder }, outcome: "applied" },
        { effect: { kind: "create-file", path: file, text: "settings" }, outcome: "applied" },
        {
          effect: { kind: "replace-file", path: file, text: "new", original: "old" },
          outcome: "applied",
        },
        {
          effect: { kind: "remove-restorable-file", path: file, original: "gone" },
          outcome: "applied",
        },
      ],
    });
    expect([create.mock.calls, createNew.mock.calls, write.mock.calls, remove.mock.calls]).toEqual([
      [[{ path: folder }]],
      [[{ path: file, text: "settings" }]],
      [[{ path: file, text: "new" }]],
      [[{ path: file }]],
    ]);
  });

  it.each([
    {
      name: "a directory that cannot be created",
      over: (roots: { readonly folder: AbsolutePath; readonly file: AbsolutePath }) =>
        ({
          create: {
            outcome: "failed",
            error: {
              kind: "directory-uncreatable",
              path: roots.folder,
              detail: { kind: "parser-text", parser: "node", text: "EACCES" },
            },
          },
          createNew: ok,
          effect: { kind: "create-directory", path: roots.folder },
        }) as const,
      stopped: {
        outcome: "failed",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    },
    {
      name: "a name already taken",
      over: (roots: { readonly folder: AbsolutePath; readonly file: AbsolutePath }) =>
        ({
          create: ok,
          createNew: { outcome: "failed", error: { kind: "already-exists", path: roots.file } },
          effect: { kind: "create-file", path: roots.file, text: "settings" },
        }) as const,
      stopped: { outcome: "already-exists" },
    },
    {
      name: "a file that cannot be created",
      over: (roots: { readonly folder: AbsolutePath; readonly file: AbsolutePath }) =>
        ({
          create: ok,
          createNew: {
            outcome: "failed",
            error: {
              kind: "uncreatable",
              path: roots.file,
              detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
            },
          },
          effect: { kind: "create-file", path: roots.file, text: "settings" },
        }) as const,
      stopped: {
        outcome: "failed",
        detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
      },
    },
  ] as const)("stops at $name, applying nothing after it", ({ over, stopped }) => {
    const roots = everyOk({ entries: [FOLDER, FILE] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [folder, file] = roots.value;
    const { create, createNew, effect } = over({ folder, file });
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: {
        createNew: vi.fn<FileCreationPort["createNew"]>().mockReturnValue(createNew),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: {
        list: vi.fn<DirectoryPort["list"]>(),
        create: vi.fn<DirectoryPort["create"]>().mockReturnValue(create),
      },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = applyEffects({
      ports,
      effects: [effect, { kind: "remove-restorable-file", path: file, original: "old" }],
    });

    expect(applied).toEqual({ outcome: "stopped", settled: [], stopped: { effect, ...stopped } });
    expect(ports.fileRemoval.remove).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "creating a file",
      createEffect: (file: AbsolutePath) =>
        ({ kind: "create-file", path: file, text: "settings" }) as const,
    },
    {
      name: "replacing a file",
      createEffect: (file: AbsolutePath) =>
        ({ kind: "replace-file", path: file, text: "new", original: "old" }) as const,
    },
  ] as const)("stops at a port that throws while $name", ({ createEffect }) => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const effect = createEffect(file.value);
    const ports = {
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockThrowOnce(new Error("the write threw")),
      },
      fileCreation: {
        createNew: vi
          .fn<FileCreationPort["createNew"]>()
          .mockThrowOnce(new Error("the write threw")),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = applyEffects({ ports, effects: [effect] });

    expect(applied).toEqual({
      outcome: "stopped",
      settled: [],
      stopped: {
        effect,
        outcome: "failed",
        detail: { kind: "parser-text", parser: "node", text: "the write threw" },
      },
    });
  });

  it.each([
    {
      name: "a file that cannot be replaced",
      createEffect: (file: AbsolutePath) =>
        ({ kind: "replace-file", path: file, text: "new", original: "old" }) as const,
      detail: { kind: "parser-text", parser: "node", text: "EROFS" },
    },
    {
      name: "a file that cannot be removed",
      createEffect: (file: AbsolutePath) =>
        ({ kind: "remove-restorable-file", path: file, original: "old" }) as const,
      detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
    },
  ] as const)("stops at $name, with its port's detail", ({ createEffect, detail }) => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const effect = createEffect(file.value);
    const ports = {
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unwritable",
            path: file.value,
            detail: { kind: "parser-text", parser: "node", text: "EROFS" },
          },
        }),
      },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: {
        remove: vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unremovable",
            path: file.value,
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        }),
      },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = applyEffects({ ports, effects: [effect] });

    expect(applied).toEqual({
      outcome: "stopped",
      settled: [],
      stopped: { effect, outcome: "failed", detail },
    });
  });
});

describe("undoWrites", () => {
  it("undoes each write through its port, going on past one that fails or throws, and names those", () => {
    const roots = everyOk({ entries: [FOLDER, FILE] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [folder, file] = roots.value;
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(ok);
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unremovable",
        path: file,
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
    });
    const write = vi.fn<FileTextPort["write"]>().mockThrowOnce(new Error("the write threw"));
    const ports = {
      fileText: { write },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty },
    };

    const undone = undoWrites({
      ports,
      writes: [
        { kind: "file-replaced", path: file, original: "old" },
        { kind: "file-created", path: file },
        { kind: "directory-created", path: folder },
      ],
    });

    expect(undone).toEqual([
      {
        written: "file-replaced",
        path: file,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "the write threw" },
        },
      },
      {
        written: "file-created",
        path: file,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    ]);
    expect([write.mock.calls, remove.mock.calls, removeEmpty.mock.calls]).toEqual([
      [[{ path: file, text: "old" }]],
      [[{ path: file }]],
      [[{ path: folder }]],
    ]);
  });

  it("names a replaced file and a created directory whose port refuses, each with its port's detail", () => {
    const roots = everyOk({ entries: [FOLDER, FILE] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [folder, file] = roots.value;
    const ports = {
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "unwritable",
            path: file,
            detail: { kind: "parser-text", parser: "node", text: "EROFS" },
          },
        }),
      },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: {
        removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "directory-unremovable",
            path: folder,
            detail: { kind: "parser-text", parser: "node", text: "ENOTEMPTY" },
          },
        }),
      },
    };

    const undone = undoWrites({
      ports,
      writes: [
        { kind: "file-replaced", path: file, original: "old" },
        { kind: "directory-created", path: folder },
      ],
    });

    expect(undone).toEqual([
      {
        written: "file-replaced",
        path: file,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "EROFS" },
        },
      },
      {
        written: "directory-created",
        path: folder,
        detail: {
          kind: "undo-failed",
          detail: { kind: "parser-text", parser: "node", text: "ENOTEMPTY" },
        },
      },
    ]);
  });
});

describe("undoWrites of a removed file", () => {
  it("puts it back with its original text", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const createNew = vi.fn<FileCreationPort["createNew"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const undone = undoWrites({
      ports,
      writes: [{ kind: "file-removed", path: file.value, original: "old" }],
    });

    expect(undone).toEqual([]);
    expect(createNew).toHaveBeenCalledExactlyOnceWith({ path: file.value, text: "old" });
  });

  it.each([
    {
      name: "it cannot be created",
      createFailure: (file: AbsolutePath): FileCreationFailure => ({
        kind: "uncreatable",
        path: file,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      }),
      unrestored: [
        {
          written: "file-removed",
          path: FILE,
          detail: {
            kind: "undo-failed",
            detail: { kind: "parser-text", parser: "node", text: "EACCES" },
          },
        },
      ],
    },
    {
      name: "another file took its place",
      createFailure: (file: AbsolutePath): FileCreationFailure => ({
        kind: "already-exists",
        path: file,
      }),
      unrestored: [{ written: "file-removed", path: FILE, detail: { kind: "path-exists" } }],
    },
  ] as const)("names it when $name", ({ createFailure, unrestored }) => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const failure = createFailure(file.value);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: {
        createNew: vi
          .fn<FileCreationPort["createNew"]>()
          .mockReturnValue({ outcome: "failed", error: failure }),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const undone = undoWrites({
      ports,
      writes: [{ kind: "file-removed", path: file.value, original: "old" }],
    });

    expect(undone).toEqual(unrestored);
  });
});

describe("applyRemovals", () => {
  it("removes a file and an empty directory through their ports, and keeps a directory that still holds entries", () => {
    const roots = everyOk({ entries: [FOLDER, FILE] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [folder, file] = roots.value;
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "team.json", kind: "file" }] });
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty },
    };

    const applied = applyRemovals({
      ports,
      effects: [
        { kind: "remove-file", path: file },
        { kind: "remove-directory-if-empty", path: folder },
        { kind: "remove-directory-if-empty", path: folder },
      ],
    });

    expect(applied).toEqual({
      outcome: "all-applied",
      settled: [
        { effect: { kind: "remove-file", path: file }, outcome: "applied" },
        { effect: { kind: "remove-directory-if-empty", path: folder }, outcome: "applied" },
        { effect: { kind: "remove-directory-if-empty", path: folder }, outcome: "kept" },
      ],
    });
    expect([remove.mock.calls, removeEmpty.mock.calls]).toEqual([
      [[{ path: file }]],
      [[{ path: folder }]],
    ]);
  });

  it("stops at a directory that cannot be listed, with what it removed before, removing nothing after it", () => {
    const roots = everyOk({ entries: [FOLDER, FILE] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [folder, file] = roots.value;
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: folder,
            detail: { kind: "parser-text", parser: "node", text: "EACCES" },
          },
        }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = applyRemovals({
      ports,
      effects: [
        { kind: "remove-file", path: file },
        { kind: "remove-directory-if-empty", path: folder },
        { kind: "remove-file", path: file },
      ],
    });

    expect(applied).toEqual({
      outcome: "stopped",
      settled: [{ effect: { kind: "remove-file", path: file }, outcome: "applied" }],
      stopped: {
        effect: { kind: "remove-directory-if-empty", path: folder },
        outcome: "failed",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
    expect(remove.mock.calls).toEqual([[{ path: file }]]);
  });

  it.each([
    {
      refused: "remove-file",
      next: "remove-directory-if-empty",
      detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
    },
    {
      refused: "remove-directory-if-empty",
      next: "remove-file",
      detail: { kind: "parser-text", parser: "node", text: "ENOTEMPTY" },
    },
  ] as const)(
    "stops at a $refused its port refuses, with the port's detail, attempting nothing after it",
    ({ refused, next, detail }) => {
      const file = createAbsoluteRoot(FILE);
      assert(file.outcome === "ok");
      const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unremovable",
          path: file.value,
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      });
      const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "directory-unremovable",
          path: file.value,
          detail: { kind: "parser-text", parser: "node", text: "ENOTEMPTY" },
        },
      });
      const ports = {
        fileText: { write: vi.fn<FileTextPort["write"]>() },
        fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
        fileRemoval: { remove },
        directory: {
          list: vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] }),
          create: vi.fn<DirectoryPort["create"]>(),
        },
        directoryRemoval: { removeEmpty },
      };

      const applied = applyRemovals({
        ports,
        effects: [
          { kind: refused, path: file.value },
          { kind: next, path: file.value },
        ],
      });

      expect(applied).toEqual({
        outcome: "stopped",
        settled: [],
        stopped: { effect: { kind: refused, path: file.value }, outcome: "failed", detail },
      });
      expect([...remove.mock.calls, ...removeEmpty.mock.calls]).toEqual([[{ path: file.value }]]);
    },
  );

  it("stops at a removal that throws, with what it threw", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: {
        remove: vi.fn<FileRemovalPort["remove"]>().mockThrowOnce(new Error("the removal threw")),
      },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = applyRemovals({ ports, effects: [{ kind: "remove-file", path: file.value }] });

    expect(applied).toEqual({
      outcome: "stopped",
      settled: [],
      stopped: {
        effect: { kind: "remove-file", path: file.value },
        outcome: "failed",
        detail: { kind: "parser-text", parser: "node", text: "the removal threw" },
      },
    });
  });
});

describe("createProofEffects", () => {
  it("applies, removes and undoes through the ports it was given", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const effects = createProofEffects({
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    });

    const applied = effects.apply({
      effects: [{ kind: "remove-restorable-file", path: file.value, original: "old" }],
    });
    const removed = effects.remove({ effects: [{ kind: "remove-file", path: file.value }] });
    const undone = effects.undo({ writes: [{ kind: "file-created", path: file.value }] });

    expect([applied, removed, undone]).toEqual([
      {
        outcome: "all-applied",
        settled: [
          {
            effect: { kind: "remove-restorable-file", path: file.value, original: "old" },
            outcome: "applied",
          },
        ],
      },
      {
        outcome: "all-applied",
        settled: [{ effect: { kind: "remove-file", path: file.value }, outcome: "applied" }],
      },
      [],
    ]);
    expect(remove.mock.calls).toEqual([
      [{ path: file.value }],
      [{ path: file.value }],
      [{ path: file.value }],
    ]);
  });
});
