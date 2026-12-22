import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import { removeSample, removeTargetCopy } from "./remove-sample.ts";
import type { TargetCopyPort } from "./target-copy-port.ts";

describe("removeTargetCopy", () => {
  it("unregisters the worktree and removes its folder", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/head/samples/0"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, firstSample] = roots.value;
    const copiesRemove = vi
      .fn<TargetCopyPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const directoriesRemove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const leftovers = removeTargetCopy({
      ports: { copies: { remove: copiesRemove }, directories: { remove: directoriesRemove } },
      repo: repoRoot,
      copy: firstSample,
    });

    expect({
      leftovers,
      unregistered: copiesRemove.mock.calls,
      removed: directoriesRemove.mock.calls,
    }).toEqual({
      leftovers: [],
      unregistered: [[{ repo: "/work/large-repo", directory: "/work/head/samples/0" }]],
      removed: [[{ directory: "/work/head/samples/0" }]],
    });
  });

  it("keeps the folder, and reports the one failure, when git still holds the worktree", () => {
    const roots = everyOk({
      entries: ["/work/sample", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [sample, repoRoot] = roots.value;
    const directoriesRemove = vi.fn<DirectoryRemovalPort["remove"]>();

    const leftovers = removeTargetCopy({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "target-copy-unremoved",
              directory: sample,
              command: { kind: "exited", status: 128, output: "fatal" },
            },
          }),
        },
        directories: { remove: directoriesRemove },
      },
      repo: repoRoot,
      copy: sample,
    });

    expect({ leftovers, removed: directoriesRemove.mock.calls }).toEqual({
      leftovers: [
        {
          kind: "target-copy-unremoved",
          directory: "/work/sample",
          command: { kind: "exited", status: 128, output: "fatal" },
        },
      ],
      removed: [],
    });
  });

  it("reports the folder it could not remove once git let the worktree go", () => {
    const roots = everyOk({
      entries: ["/work/sample", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [sample, repoRoot] = roots.value;

    const leftovers = removeTargetCopy({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        directories: {
          remove: vi.fn<DirectoryRemovalPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "directory-unremoved", directory: sample, detail: "EBUSY" },
          }),
        },
      },
      repo: repoRoot,
      copy: sample,
    });

    expect(leftovers).toEqual([
      { kind: "directory-unremoved", directory: "/work/sample", detail: "EBUSY" },
    ]);
  });
});

describe("removeSample", () => {
  it("removes a written sample's copy, then its temporary folder outside the copy", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/head/samples/0", "/tmp/hone-4f2a"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, firstSample, sampleTemporary] = roots.value;
    const directoriesRemove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const leftovers = removeSample({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        directories: { remove: directoriesRemove },
      },
      repo: repoRoot,
      sample: {
        kind: "written",
        copy: firstSample,
        temporaryFolder: sampleTemporary,
        setUpMilliseconds: 2_000,
      },
    });

    expect({ leftovers, removed: directoriesRemove.mock.calls }).toEqual({
      leftovers: [],
      removed: [[{ directory: "/work/head/samples/0" }], [{ directory: "/tmp/hone-4f2a" }]],
    });
  });

  it("reports a temporary folder it could not remove after the copy's own leftover", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/head/samples/0", "/tmp/hone-4f2a"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, firstSample, sampleTemporary] = roots.value;
    const directoriesRemove = vi.fn<DirectoryRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "directory-unremoved", directory: sampleTemporary, detail: "EBUSY" },
    });

    const leftovers = removeSample({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "target-copy-unremoved",
              directory: firstSample,
              command: { kind: "exited", status: 128, output: "fatal" },
            },
          }),
        },
        directories: { remove: directoriesRemove },
      },
      repo: repoRoot,
      sample: {
        kind: "written",
        copy: firstSample,
        temporaryFolder: sampleTemporary,
        setUpMilliseconds: 2_000,
      },
    });

    expect(leftovers).toEqual([
      {
        kind: "target-copy-unremoved",
        directory: "/work/head/samples/0",
        command: { kind: "exited", status: 128, output: "fatal" },
      },
      { kind: "directory-unremoved", directory: "/tmp/hone-4f2a", detail: "EBUSY" },
    ]);
  });

  it("removes only the copy of a sample it could not finish writing", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/head/samples/0"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, firstSample] = roots.value;
    const directoriesRemove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const leftovers = removeSample({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        directories: { remove: directoriesRemove },
      },
      repo: repoRoot,
      sample: {
        kind: "unwritten",
        copy: firstSample,
        refusal: { side: "head", failure: { kind: "lockfile-missing" } },
      },
    });

    expect({ leftovers, removed: directoriesRemove.mock.calls }).toEqual({
      leftovers: [],
      removed: [[{ directory: "/work/head/samples/0" }]],
    });
  });
});
