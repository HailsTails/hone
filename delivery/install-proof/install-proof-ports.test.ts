import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryTreePort } from "../../src/application/ports/file-system/directory-tree-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import {
  createDefaultDirectoryPort,
  createDefaultEntryKindPort,
  createDefaultFileTextPort,
} from "../../src/infrastructure/node/file-system/file-system-port.ts";
import type { EntryDisposition } from "./install-proof-plan.ts";
import {
  createDefaultScratchFilesPort,
  createScratchFilesPort,
  type ScratchFilesSurface,
} from "./install-proof-ports.ts";

const PERMISSION_DENIED = new Error("EACCES: permission denied, rm '/scratch/proof'");

const surfaceOver = (surface: Partial<ScratchFilesSurface>): ScratchFilesSurface => ({
  makeTemporaryDirectory: vi.fn(),
  makeDirectory: vi.fn(),
  copyTree: vi.fn(),
  digestOf: vi.fn(),
  realPathOf: vi.fn(),
  ...surface,
});

const treeOver = (tree: Partial<DirectoryTreePort>): DirectoryTreePort => ({
  list: vi.fn<DirectoryTreePort["list"]>(),
  remove: vi.fn<DirectoryTreePort["remove"]>(),
  ...tree,
});

const keepEverything = (): EntryDisposition => "kept";

describe("createScratchFilesPort createTemporaryDirectory", () => {
  it("returns the directory the surface made, for the requested prefix", () => {
    const makeTemporaryDirectory = vi
      .fn<ScratchFilesSurface["makeTemporaryDirectory"]>()
      .mockReturnValue("/scratch/proof-1");

    const created = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({ makeTemporaryDirectory }),
    }).createTemporaryDirectory({
      prefix: "proof-",
    });

    expect({ created, calls: makeTemporaryDirectory.mock.calls }).toEqual({
      created: { outcome: "ok", value: "/scratch/proof-1" },
      calls: [[{ prefix: "proof-" }]],
    });
  });

  it("returns Node's thrown message when the surface throws", () => {
    const created = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({
        makeTemporaryDirectory: vi
          .fn<ScratchFilesSurface["makeTemporaryDirectory"]>()
          .mockThrow(PERMISSION_DENIED),
      }),
    }).createTemporaryDirectory({ prefix: "proof-" });

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "parser-text",
        parser: "node",
        text: "EACCES: permission denied, rm '/scratch/proof'",
      },
    });
  });
});

describe("createScratchFilesPort makeDirectory", () => {
  it("makes the requested directory", () => {
    const makeDirectory = vi.fn<ScratchFilesSurface["makeDirectory"]>();

    const made = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({ makeDirectory }),
    }).makeDirectory({ path: "/scratch/toolchain" });

    expect({ made, calls: makeDirectory.mock.calls }).toEqual({
      made: { outcome: "ok", value: null },
      calls: [[{ path: "/scratch/toolchain" }]],
    });
  });

  it("returns Node's thrown message when making the directory throws", () => {
    const made = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({
        makeDirectory: vi.fn<ScratchFilesSurface["makeDirectory"]>().mockThrow(PERMISSION_DENIED),
      }),
    }).makeDirectory({ path: "/scratch/toolchain" });

    expect(made).toEqual({
      outcome: "failed",
      error: {
        kind: "parser-text",
        parser: "node",
        text: "EACCES: permission denied, rm '/scratch/proof'",
      },
    });
  });
});

const SCRATCH_PROOF = "/scratch/proof";

describe("createScratchFilesPort removeTree", () => {
  it("removes the requested tree through the directory tree port", () => {
    const remove = vi
      .fn<DirectoryTreePort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const removed = createScratchFilesPort({
      surface: surfaceOver({}),
      tree: treeOver({ remove }),
    }).removeTree({ path: "/scratch/proof" });

    expect({ removed, calls: remove.mock.calls }).toEqual({
      removed: { outcome: "ok", value: null },
      calls: [[{ path: "/scratch/proof" }]],
    });
  });

  it("returns Node's words through the tree port when removing fails", () => {
    const scratchProof = createAbsoluteRoot(SCRATCH_PROOF);
    assert(scratchProof.outcome === "ok");
    const remove = vi.fn<DirectoryTreePort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "directory-tree-unremovable",
        path: scratchProof.value,
        detail: { kind: "parser-text", parser: "node", text: "EACCES: permission denied" },
      },
    });

    const removal = createScratchFilesPort({
      surface: surfaceOver({}),
      tree: treeOver({ remove }),
    }).removeTree({
      path: "/scratch/proof",
    });

    expect(removal).toEqual({
      outcome: "failed",
      error: { kind: "parser-text", parser: "node", text: "EACCES: permission denied" },
    });
  });
});

describe("createScratchFilesPort copyTree", () => {
  it("copies from and to the requested paths with the given disposition", () => {
    const copyTree = vi.fn<ScratchFilesSurface["copyTree"]>();

    const copied = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({ copyTree }),
    }).copyTree({
      from: "/package/core",
      to: "/repo/tools/hone/core",
      disposition: keepEverything,
    });

    expect({ copied, calls: copyTree.mock.calls }).toEqual({
      copied: { outcome: "ok", value: null },
      calls: [
        [{ from: "/package/core", to: "/repo/tools/hone/core", disposition: keepEverything }],
      ],
    });
  });

  it("returns Node's thrown message when copying throws", () => {
    const copied = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({
        copyTree: vi.fn<ScratchFilesSurface["copyTree"]>().mockThrow(PERMISSION_DENIED),
      }),
    }).copyTree({
      from: "/package/core",
      to: "/repo/tools/hone/core",
      disposition: keepEverything,
    });

    expect(copied).toEqual({
      outcome: "failed",
      error: {
        kind: "parser-text",
        parser: "node",
        text: "EACCES: permission denied, rm '/scratch/proof'",
      },
    });
  });
});

describe("createScratchFilesPort listTree", () => {
  it("returns the entries the directory tree port listed, folders named as folders", () => {
    const list = vi.fn<DirectoryTreePort["list"]>().mockReturnValue({
      outcome: "ok",
      value: [
        { path: "core", name: "core", kind: "directory" },
        { path: "core/a.ts", name: "a.ts", kind: "file" },
      ],
    });

    const listed = createScratchFilesPort({
      surface: surfaceOver({}),
      tree: treeOver({ list }),
    }).listTree({ path: "/repo/tools/hone" });

    expect({ listed, calls: list.mock.calls }).toEqual({
      listed: {
        outcome: "ok",
        value: [
          { path: "core", name: "core", entryKind: "folder" },
          { path: "core/a.ts", name: "a.ts", entryKind: "file" },
        ],
      },
      calls: [[{ path: "/repo/tools/hone" }]],
    });
  });

  it("returns Node's words through the tree port when listing fails", () => {
    const scratchProof = createAbsoluteRoot(SCRATCH_PROOF);
    assert(scratchProof.outcome === "ok");
    const list = vi.fn<DirectoryTreePort["list"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "directory-tree-unreadable",
        path: scratchProof.value,
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });

    const tree = createScratchFilesPort({
      surface: surfaceOver({}),
      tree: treeOver({ list }),
    }).listTree({
      path: "/repo/tools/hone",
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "parser-text", parser: "node", text: "ENOENT" },
    });
  });
});

describe("createScratchFilesPort given a path that is not absolute", () => {
  it("returns path-not-absolute from removeTree and from listTree, reaching the tree port with neither", () => {
    const tree = treeOver({});
    const scratch = createScratchFilesPort({ surface: surfaceOver({}), tree });

    const removed = scratch.removeTree({ path: "relative/proof" });
    const listed = scratch.listTree({ path: "relative/proof" });

    expect({ removed, listed }).toEqual({
      removed: {
        outcome: "failed",
        error: { kind: "path-not-absolute", path: "relative/proof" },
      },
      listed: {
        outcome: "failed",
        error: { kind: "path-not-absolute", path: "relative/proof" },
      },
    });
    expect(tree.remove).not.toHaveBeenCalled();
    expect(tree.list).not.toHaveBeenCalled();
  });
});

describe("createScratchFilesPort realPathOf", () => {
  it("returns the real path the surface resolved for the requested path", () => {
    const realPathOf = vi.fn<ScratchFilesSurface["realPathOf"]>().mockReturnValue("/store/zod");

    const resolved = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({ realPathOf }),
    }).realPathOf({ path: "/repo/node_modules/zod" });

    expect({ resolved, calls: realPathOf.mock.calls }).toEqual({
      resolved: { outcome: "ok", value: "/store/zod" },
      calls: [[{ path: "/repo/node_modules/zod" }]],
    });
  });

  it("returns Node's thrown message when the path cannot be resolved", () => {
    const resolved = createScratchFilesPort({
      tree: treeOver({}),
      surface: surfaceOver({
        realPathOf: vi.fn<ScratchFilesSurface["realPathOf"]>().mockThrow(PERMISSION_DENIED),
      }),
    }).realPathOf({ path: "/repo/node_modules/zod" });

    expect(resolved).toEqual({
      outcome: "failed",
      error: {
        kind: "parser-text",
        parser: "node",
        text: "EACCES: permission denied, rm '/scratch/proof'",
      },
    });
  });
});

describe("createDefaultScratchFilesPort lists and removes a tree through the directory tree port", () => {
  it("lists each entry of a tree by slash-separated path and kind, then removes the whole tree", () => {
    const scratch = createDefaultScratchFilesPort();
    const created = scratch.createTemporaryDirectory({ prefix: "hone-scratch-tree-" });
    assert(created.outcome === "ok");
    const folder = absolutePathSchema.parse(created.value);
    createDefaultDirectoryPort({}).create({ path: absolutePathSchema.parse(`${folder}/folder`) });
    createDefaultFileTextPort({}).write({ path: `${folder}/folder/file.txt`, text: "text" });

    const tree = scratch.listTree({ path: folder });
    const removal = scratch.removeTree({ path: folder });
    const kind = createDefaultEntryKindPort({}).kindOf({ path: folder });

    expect({ tree, removal, kind }).toEqual({
      tree: {
        outcome: "ok",
        value: [
          { path: "folder", name: "folder", entryKind: "folder" },
          { path: "folder/file.txt", name: "file.txt", entryKind: "file" },
        ],
      },
      removal: { outcome: "ok", value: null },
      kind: "absent",
    });
  });

  it("reports listing a tree that is not there as a failure", () => {
    const scratch = createDefaultScratchFilesPort();
    const created = scratch.createTemporaryDirectory({ prefix: "hone-scratch-absent-" });
    assert(created.outcome === "ok");
    scratch.removeTree({ path: created.value });

    const tree = scratch.listTree({ path: created.value });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "parser-text", parser: "node", text: expect.stringMatching(/^ENOENT: /u) },
    });
  });
});
