import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { DirectoryPort } from "../../ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../../ports/file-system/directory-removal-port.ts";
import type {
  FileCreationFailure,
  FileCreationPort,
} from "../../ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../../ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import { appliedEffects, proofEffectsOver, undoneWrites } from "./applied-effects.ts";

const FOLDER = "/repo/hone-records";

const FILE = "/repo/hone.config.json";

const ok = { outcome: "ok", value: undefined } as const;

describe("appliedEffects", () => {
  it("applies every effect through its port, in order, and says all were applied", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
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

    const applied = appliedEffects({
      ports,
      effects: [
        { kind: "create-directory", path: folder.value },
        { kind: "create-file", path: file.value, text: "settings" },
        { kind: "replace-file", path: file.value, text: "new", original: "old" },
        { kind: "remove-file", path: file.value },
      ],
    });

    expect(applied).toEqual({
      outcome: "all-applied",
      settled: [
        { effect: { kind: "create-directory", path: folder.value }, outcome: "applied" },
        { effect: { kind: "create-file", path: file.value, text: "settings" }, outcome: "applied" },
        {
          effect: { kind: "replace-file", path: file.value, text: "new", original: "old" },
          outcome: "applied",
        },
        { effect: { kind: "remove-file", path: file.value }, outcome: "applied" },
      ],
    });
    expect([create.mock.calls, createNew.mock.calls, write.mock.calls, remove.mock.calls]).toEqual([
      [[{ path: folder.value }]],
      [[{ path: file.value, text: "settings" }]],
      [[{ path: file.value, text: "new" }]],
      [[{ path: file.value }]],
    ]);
  });

  it("removes a directory it finds empty, and keeps one that still holds entries", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "team.json", kind: "file" }] });
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty },
    };

    const applied = appliedEffects({
      ports,
      effects: [
        { kind: "remove-directory-if-empty", path: folder.value },
        { kind: "remove-directory-if-empty", path: folder.value },
      ],
    });

    expect(applied).toEqual({
      outcome: "all-applied",
      settled: [
        { effect: { kind: "remove-directory-if-empty", path: folder.value }, outcome: "applied" },
        { effect: { kind: "remove-directory-if-empty", path: folder.value }, outcome: "kept" },
      ],
    });
    expect(removeEmpty.mock.calls).toEqual([[{ path: folder.value }]]);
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
          list: { outcome: "ok", value: [] },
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
          list: { outcome: "ok", value: [] },
          effect: { kind: "create-file", path: roots.file, text: "settings" },
        }) as const,
      stopped: { outcome: "already-exists", detail: "/repo/hone.config.json already exists" },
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
          list: { outcome: "ok", value: [] },
          effect: { kind: "create-file", path: roots.file, text: "settings" },
        }) as const,
      stopped: { outcome: "failed", detail: "ENOSPC" },
    },
    {
      name: "a directory that cannot be listed",
      over: (roots: { readonly folder: AbsolutePath; readonly file: AbsolutePath }) =>
        ({
          create: ok,
          createNew: ok,
          list: {
            outcome: "failed",
            error: { kind: "directory-unreadable", path: roots.folder, detail: "EACCES" },
          },
          effect: { kind: "remove-directory-if-empty", path: roots.folder },
        }) as const,
      stopped: { outcome: "failed", detail: "EACCES" },
    },
  ] as const)("stops at $name, applying nothing after it", ({ over, stopped }) => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const { create, createNew, list, effect } = over({ folder: folder.value, file: file.value });
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: {
        createNew: vi.fn<FileCreationPort["createNew"]>().mockReturnValue(createNew),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValue(list),
        create: vi.fn<DirectoryPort["create"]>().mockReturnValue(create),
      },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = appliedEffects({
      ports,
      effects: [effect, { kind: "remove-file", path: file.value }],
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

    const applied = appliedEffects({ ports, effects: [effect] });

    expect(applied).toEqual({
      outcome: "stopped",
      settled: [],
      stopped: { effect, outcome: "failed", detail: "the write threw" },
    });
  });
});

describe("undoneWrites", () => {
  it("undoes each write through its port, going on past one that fails or throws, and names those", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(ok);
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unremovable", path: file.value, detail: "EBUSY" },
    });
    const write = vi.fn<FileTextPort["write"]>().mockThrowOnce(new Error("the write threw"));
    const ports = {
      fileText: { write },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty },
    };

    const undone = undoneWrites({
      ports,
      writes: [
        { kind: "file-replaced", path: file.value, original: "old" },
        { kind: "file-created", path: file.value },
        { kind: "directory-created", path: folder.value },
      ],
    });

    expect(undone).toEqual([
      { written: "file-replaced", path: file.value, detail: "the write threw" },
      { written: "file-created", path: file.value, detail: "EBUSY" },
    ]);
    expect([write.mock.calls, remove.mock.calls, removeEmpty.mock.calls]).toEqual([
      [[{ path: file.value, text: "old" }]],
      [[{ path: file.value }]],
      [[{ path: folder.value }]],
    ]);
  });
});

describe("undoneWrites of a removed file", () => {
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

    const undone = undoneWrites({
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
        detail: "EACCES",
      }),
      unrestored: [{ written: "file-removed", path: FILE, detail: "EACCES" }],
    },
    {
      name: "another file took its place",
      createFailure: (file: AbsolutePath): FileCreationFailure => ({
        kind: "already-exists",
        path: file,
      }),
      unrestored: [
        { written: "file-removed", path: FILE, detail: "/repo/hone.config.json already exists" },
      ],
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

    const undone = undoneWrites({
      ports,
      writes: [{ kind: "file-removed", path: file.value, original: "old" }],
    });

    expect(undone).toEqual(unrestored);
  });
});

describe("appliedEffects on a restorable removal", () => {
  it("removes the file through the removal port", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const ports = {
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    };

    const applied = appliedEffects({
      ports,
      effects: [{ kind: "remove-restorable-file", path: file.value, original: "old" }],
    });

    expect(applied).toEqual({
      outcome: "all-applied",
      settled: [
        {
          effect: { kind: "remove-restorable-file", path: file.value, original: "old" },
          outcome: "applied",
        },
      ],
    });
    expect(remove).toHaveBeenCalledExactlyOnceWith({ path: file.value });
  });
});

describe("proofEffectsOver", () => {
  it("applies and undoes through the ports it was given", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(ok);
    const effects = proofEffectsOver({
      fileText: { write: vi.fn<FileTextPort["write"]>() },
      fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
      fileRemoval: { remove },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    });

    const applied = effects.apply({ effects: [{ kind: "remove-file", path: file.value }] });
    const undone = effects.undo({ writes: [{ kind: "file-created", path: file.value }] });

    expect([applied, undone]).toEqual([
      {
        outcome: "all-applied",
        settled: [{ effect: { kind: "remove-file", path: file.value }, outcome: "applied" }],
      },
      [],
    ]);
    expect(remove.mock.calls).toEqual([[{ path: file.value }], [{ path: file.value }]]);
  });
});
