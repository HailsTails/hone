import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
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
    const roots = { folder: FOLDER, file: FILE };
    assert(areAbsolutePaths(roots));
    const { folder, file } = roots;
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
            error: { kind: "directory-uncreatable", path: roots.folder, detail: "EACCES" },
          },
          createNew: ok,
          effect: { kind: "create-directory", path: roots.folder },
        }) as const,
      stopped: { outcome: "failed", detail: "EACCES" },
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
            error: { kind: "uncreatable", path: roots.file, detail: "ENOSPC" },
          },
          effect: { kind: "create-file", path: roots.file, text: "settings" },
        }) as const,
      stopped: { outcome: "failed", detail: "ENOSPC" },
    },
  ] as const)("stops at $name, applying nothing after it", ({ over, stopped }) => {
    const roots = { folder: FOLDER, file: FILE };
    assert(areAbsolutePaths(roots));
    const { folder, file } = roots;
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
      stopped: { effect, outcome: "failed", detail: "the write threw" },
    });
  });

  it.each([
    {
      name: "a file that cannot be replaced",
      createEffect: (file: AbsolutePath) =>
        ({ kind: "replace-file", path: file, text: "new", original: "old" }) as const,
      detail: "EROFS",
    },
    {
      name: "a file that cannot be removed",
      createEffect: (file: AbsolutePath) =>
        ({ kind: "remove-restorable-file", path: file, original: "old" }) as const,
      detail: "EBUSY",
    },
  ] as const)("stops at $name, with its port's detail", ({ createEffect, detail }) => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const effect = createEffect(file.value);
    const ports = {
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unwritable", path: file.value, detail: "EROFS" },
        }),
      },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: {
        remove: vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unremovable", path: file.value, detail: "EBUSY" },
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
    const roots = { folder: FOLDER, file: FILE, config: "/repo/eslint.config.mjs" };
    assert(areAbsolutePaths(roots));
    const { folder, file, config } = roots;
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(ok);
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unremovable", path: file, detail: "EBUSY" },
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
        { kind: "file-replaced", path: config, original: "old" },
        { kind: "file-created", path: file },
        { kind: "directory-created", path: folder },
      ],
    });

    expect(undone).toEqual([
      {
        written: "file-replaced",
        path: config,
        detail: { kind: "undo-failed", detail: "the write threw" },
      },
      { written: "file-created", path: file, detail: { kind: "undo-failed", detail: "EBUSY" } },
    ]);
    expect([write.mock.calls, remove.mock.calls, removeEmpty.mock.calls]).toEqual([
      [[{ path: config, text: "old" }]],
      [[{ path: file }]],
      [[{ path: folder }]],
    ]);
  });

  it("names a replaced file and a created directory whose port refuses, each with its port's detail", () => {
    const roots = { folder: FOLDER, file: FILE };
    assert(areAbsolutePaths(roots));
    const { folder, file } = roots;
    const ports = {
      fileText: {
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unwritable", path: file, detail: "EROFS" },
        }),
      },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: {
        removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "directory-unremovable", path: folder, detail: "ENOTEMPTY" },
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
      { written: "file-replaced", path: file, detail: { kind: "undo-failed", detail: "EROFS" } },
      {
        written: "directory-created",
        path: folder,
        detail: { kind: "undo-failed", detail: "ENOTEMPTY" },
      },
    ]);
  });
});

describe("undoWrites of a removed file", () => {
  it("names a removed link whose target was gone, writing nothing in its place", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const createNew = vi.fn<FileCreationPort["createNew"]>();
    const write = vi.fn<FileTextPort["write"]>();
    const ports = {
      fileText: { write },
      fileCreation: { createNew },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const undone = undoWrites({
      ports,
      writes: [{ kind: "broken-link-removed", path: file.value }],
    });

    expect(undone).toEqual([
      { written: "broken-link-removed", path: file.value, detail: { kind: "link-lost" } },
    ]);
    expect([createNew.mock.calls, write.mock.calls]).toEqual([[], []]);
  });

  it("puts its text back, and says that only the text is back", () => {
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

    expect(undone).toEqual([
      { written: "file-removed", path: file.value, detail: { kind: "text-alone-restored" } },
    ]);
    expect(createNew).toHaveBeenCalledExactlyOnceWith({ path: file.value, text: "old" });
  });

  it.each([
    {
      name: "it cannot be created",
      createFailure: (file: AbsolutePath): FileCreationFailure => ({
        kind: "uncreatable",
        path: file,
        detail: "EACCES",
      }),
      unrestored: [
        { written: "file-removed", path: FILE, detail: { kind: "undo-failed", detail: "EACCES" } },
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

describe("undoWrites of a file the run replaced and then removed", () => {
  it("leaves alone a file that has since taken its place, and goes on undoing other paths", () => {
    const paths = { taken: "/repo/taken.json", free: "/repo/free.json" } as const;
    assert(areAbsolutePaths(paths));
    const createNew = vi
      .fn<FileCreationPort["createNew"]>()
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "already-exists", path: paths.taken },
      })
      .mockReturnValueOnce(ok);
    const write = vi.fn<FileTextPort["write"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write },
      fileCreation: { createNew },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const undone = undoWrites({
      ports,
      writes: [
        { kind: "file-removed", path: paths.taken, original: "patched" },
        { kind: "file-removed", path: paths.free, original: "patched" },
        { kind: "file-replaced", path: paths.taken, original: "committed" },
        { kind: "file-replaced", path: paths.free, original: "committed" },
      ],
    });

    expect(undone).toEqual([
      { written: "file-removed", path: paths.taken, detail: { kind: "path-exists" } },
      { written: "file-removed", path: paths.free, detail: { kind: "text-alone-restored" } },
    ]);
    expect(write).toHaveBeenCalledExactlyOnceWith({ path: paths.free, text: "committed" });
  });

  it.each([
    {
      removal: { kind: "broken-link-removed" },
      detail: { kind: "link-lost" },
    },
    {
      removal: { kind: "file-removed", original: "patched" },
      detail: { kind: "undo-failed", detail: "EACCES" },
    },
  ] as const)(
    "writes nothing older to a path whose removal it cannot undo, a $removal.kind",
    ({ removal, detail }) => {
      const paths = { lost: "/repo/lost.json" } as const;
      assert(areAbsolutePaths(paths));
      const write = vi.fn<FileTextPort["write"]>();
      const ports = {
        fileText: { write },
        fileCreation: {
          createNew: vi.fn<FileCreationPort["createNew"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "uncreatable", path: paths.lost, detail: "EACCES" },
          }),
        },
        fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
        directory: {
          list: vi.fn<DirectoryPort["list"]>(),
          create: vi.fn<DirectoryPort["create"]>(),
        },
        directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
      };

      const undone = undoWrites({
        ports,
        writes: [
          { ...removal, path: paths.lost },
          { kind: "file-replaced", path: paths.lost, original: "committed" },
        ],
      });

      expect(undone).toEqual([{ written: removal.kind, path: paths.lost, detail }]);
      expect(write).not.toHaveBeenCalled();
    },
  );
});

describe("undoWrites of a file the same run created", () => {
  it("leaves it gone when the run removed it again, and removes it once when the run went on writing it", () => {
    const paths = { pruned: "/repo/pruned.json", kept: "/repo/kept.json" } as const;
    assert(areAbsolutePaths(paths));
    const createNew = vi.fn<FileCreationPort["createNew"]>();
    const write = vi.fn<FileTextPort["write"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write },
      fileCreation: { createNew },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const undone = undoWrites({
      ports,
      writes: [
        { kind: "file-replaced", path: paths.kept, original: "first" },
        { kind: "file-removed", path: paths.pruned, original: "second" },
        { kind: "file-replaced", path: paths.pruned, original: "first" },
        { kind: "file-created", path: paths.kept },
        { kind: "file-created", path: paths.pruned },
      ],
    });

    expect([undone, createNew.mock.calls, write.mock.calls]).toEqual([[], [], []]);
    expect(remove).toHaveBeenCalledExactlyOnceWith({ path: paths.kept });
  });

  it("puts a removed file's text back when the run then wrote a new one in its place", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const createNew = vi.fn<FileCreationPort["createNew"]>().mockReturnValue(ok);
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const undone = undoWrites({
      ports,
      writes: [
        { kind: "file-created", path: file.value },
        { kind: "file-removed", path: file.value, original: "old" },
      ],
    });

    expect(undone).toEqual([
      { written: "file-removed", path: file.value, detail: { kind: "text-alone-restored" } },
    ]);
    expect(remove).toHaveBeenCalledExactlyOnceWith({ path: file.value });
    expect(createNew).toHaveBeenCalledExactlyOnceWith({ path: file.value, text: "old" });
  });
});

describe("applyRemovals", () => {
  it("removes a file and an empty directory through their ports, and keeps a directory that still holds entries", () => {
    const roots = { folder: FOLDER, file: FILE };
    assert(areAbsolutePaths(roots));
    const { folder, file } = roots;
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
    const roots = { folder: FOLDER, file: FILE };
    assert(areAbsolutePaths(roots));
    const { folder, file } = roots;
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "directory-unreadable", path: folder, detail: "EACCES" },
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
        detail: "EACCES",
      },
    });
    expect(remove.mock.calls).toEqual([[{ path: file }]]);
  });

  it.each([
    { refused: "remove-file", next: "remove-directory-if-empty", detail: "EBUSY" },
    { refused: "remove-directory-if-empty", next: "remove-file", detail: "ENOTEMPTY" },
  ] as const)(
    "stops at a $refused its port refuses, with the port's detail, attempting nothing after it",
    ({ refused, next, detail }) => {
      const file = createAbsoluteRoot(FILE);
      assert(file.outcome === "ok");
      const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unremovable", path: file.value, detail: "EBUSY" },
      });
      const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "directory-unremovable", path: file.value, detail: "ENOTEMPTY" },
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
        detail: "the removal threw",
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
