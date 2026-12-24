import { assert, describe, expect, it, vi } from "vitest";

import type { PackageManifestPort } from "../../src/application/ports/host/package-manifest-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { ClockPort } from "./clock-port.ts";
import type { TargetCopyPort } from "./target-copy-port.ts";
import type { TargetTreePort } from "./target-tree-port.ts";
import type { TemporaryFolderPort } from "./temporary-folder-port.ts";
import { writeSample } from "./write-sample.ts";

const WRITTEN = { outcome: "ok", value: null } as const;

const RESOLVED_HONE = "/work/head/node_modules/.pnpm/hone/package.json";

describe("writeSample", () => {
  it("makes a fresh sample worktree under the side's install, writes the tree, and times the set-up", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const thirdSample = createAbsoluteRoot("/work/head/samples/2");
    assert(thirdSample.outcome === "ok");
    const sampleTemporary = createAbsoluteRoot("/work/head/samples/2/.tmp");
    assert(sampleTemporary.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const install = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: RESOLVED_HONE,
    };
    const copiesRead = vi
      .fn<TargetCopyPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: thirdSample.value });
    const treesWrite = vi.fn<TargetTreePort["write"]>().mockReturnValue(WRITTEN);
    const writeTemporaryFolder = vi
      .fn<TemporaryFolderPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: sampleTemporary.value });

    const sample = writeSample({
      ports: {
        copies: {
          read: copiesRead,
          write: vi.fn<TargetCopyPort["write"]>().mockReturnValue(WRITTEN),
        },
        trees: { write: treesWrite },
        resolutions: {
          read: vi
            .fn<PackageManifestPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: install.resolvedHone }),
        },
        temporaryFolders: { write: writeTemporaryFolder },
        clock: {
          read: vi.fn<ClockPort["read"]>().mockReturnValueOnce(0).mockReturnValueOnce(2_000),
        },
      },
      repo: repoRoot.value,
      side: "head",
      sampleIndex: 2,
      install,
      tree: "4b825dc6",
    });

    expect({ sample, placed: copiesRead.mock.calls, written: treesWrite.mock.calls }).toEqual({
      sample: {
        kind: "written",
        copy: "/work/head/samples/2",
        temporaryFolder: "/work/head/samples/2/.tmp",
        setUpMilliseconds: 2_000,
      },
      placed: [
        [{ repo: "/work/large-repo", place: { kind: "sample", side: "head", sampleIndex: 2 } }],
      ],
      written: [[{ copy: "/work/head/samples/2", tree: "4b825dc6" }]],
    });
  });

  it("writes the sample's temporary folder outside its copy", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const thirdSample = createAbsoluteRoot("/work/head/samples/2");
    assert(thirdSample.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const install = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: RESOLVED_HONE,
    };
    const writeTemporaryFolder = vi
      .fn<TemporaryFolderPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: thirdSample.value });

    writeSample({
      ports: {
        copies: {
          read: () => ({ outcome: "ok", value: thirdSample.value }),
          write: () => WRITTEN,
        },
        trees: { write: () => WRITTEN },
        resolutions: { read: () => ({ outcome: "ok", value: install.resolvedHone }) },
        temporaryFolders: { write: writeTemporaryFolder },
        clock: { read: () => 0 },
      },
      repo: repoRoot.value,
      side: "head",
      sampleIndex: 2,
      install,
      tree: "4b825dc6",
    });

    expect(writeTemporaryFolder).toHaveBeenCalledWith({
      place: "sample",
      outside: "/work/head/samples/2",
    });
  });

  it("refuses the sample when its Hone resolves to a different file from its side's install", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const firstSample = createAbsoluteRoot("/work/head/samples/0");
    assert(firstSample.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const install = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: RESOLVED_HONE,
    };
    const resolutionsRead = vi
      .fn<PackageManifestPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "/work/large-repo/node_modules/hone/package.json" });

    const sample = writeSample({
      ports: {
        copies: {
          read: vi
            .fn<TargetCopyPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: firstSample.value }),
          write: vi.fn<TargetCopyPort["write"]>().mockReturnValue(WRITTEN),
        },
        trees: { write: vi.fn<TargetTreePort["write"]>().mockReturnValue(WRITTEN) },
        resolutions: { read: resolutionsRead },
        temporaryFolders: { write: vi.fn<TemporaryFolderPort["write"]>() },
        clock: { read: vi.fn<ClockPort["read"]>().mockReturnValue(0) },
      },
      repo: repoRoot.value,
      side: "head",
      sampleIndex: 0,
      install,
      tree: "4b825dc6",
    });

    expect({ sample, resolvedFrom: resolutionsRead.mock.calls }).toEqual({
      sample: {
        kind: "unwritten",
        copy: "/work/head/samples/0",
        refusal: {
          side: "head",
          failure: {
            kind: "hone-outside-install",
            resolved: "/work/large-repo/node_modules/hone/package.json",
            installResolved: RESOLVED_HONE,
            install: "/work/head",
          },
        },
      },
      resolvedFrom: [[{ packageName: "@hailstails/hone", folder: "/work/head/samples/0" }]],
    });
  });

  it("refuses with no worktree to remove when the sample cannot be placed", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const install = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: RESOLVED_HONE,
    };
    const copiesWrite = vi.fn<TargetCopyPort["write"]>();

    const sample = writeSample({
      ports: {
        copies: {
          read: vi.fn<TargetCopyPort["read"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "target-copy-unresolved", path: "samples/0" },
          }),
          write: copiesWrite,
        },
        trees: { write: vi.fn<TargetTreePort["write"]>() },
        resolutions: { read: vi.fn<PackageManifestPort["read"]>() },
        temporaryFolders: { write: vi.fn<TemporaryFolderPort["write"]>() },
        clock: { read: vi.fn<ClockPort["read"]>() },
      },
      repo: repoRoot.value,
      side: "head",
      sampleIndex: 0,
      install,
      tree: "4b825dc6",
    });

    expect({ sample, copied: copiesWrite.mock.calls }).toEqual({
      sample: {
        kind: "unplaced",
        refusal: { side: "head", failure: { kind: "target-copy-unresolved", path: "samples/0" } },
      },
      copied: [],
    });
  });

  it("refuses with no worktree to remove, and writes nothing, when git refuses the sample's worktree", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const firstSample = createAbsoluteRoot("/work/head/samples/0");
    assert(firstSample.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const install = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: RESOLVED_HONE,
    };
    const treesWrite = vi.fn<TargetTreePort["write"]>();

    const sample = writeSample({
      ports: {
        copies: {
          read: vi
            .fn<TargetCopyPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: firstSample.value }),
          write: vi.fn<TargetCopyPort["write"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "target-uncopied",
              command: { kind: "exited", status: 128, output: "fatal: already exists" },
            },
          }),
        },
        trees: { write: treesWrite },
        resolutions: { read: vi.fn<PackageManifestPort["read"]>() },
        temporaryFolders: { write: vi.fn<TemporaryFolderPort["write"]>() },
        clock: { read: vi.fn<ClockPort["read"]>().mockReturnValue(0) },
      },
      repo: repoRoot.value,
      side: "head",
      sampleIndex: 0,
      install,
      tree: "4b825dc6",
    });

    expect({ sample, written: treesWrite.mock.calls }).toEqual({
      sample: {
        kind: "unplaced",
        refusal: {
          side: "head",
          failure: {
            kind: "target-uncopied",
            command: { kind: "exited", status: 128, output: "fatal: already exists" },
          },
        },
      },
      written: [],
    });
  });
});
