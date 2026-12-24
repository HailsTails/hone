import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import { removeSample, removeTargetCopy } from "./remove-sample.ts";
import type { TargetCopyPort } from "./target-copy-port.ts";

describe("removeTargetCopy", () => {
  it("unregisters the worktree and removes its folder", () => {
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const firstSample = createAbsoluteRoot("/work/head/samples/0");
    assert(firstSample.outcome === "ok");
    const copiesRemove = vi
      .fn<TargetCopyPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const directoriesRemove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const leftovers = removeTargetCopy({
      ports: { copies: { remove: copiesRemove }, directories: { remove: directoriesRemove } },
      repo: repoRoot.value,
      copy: firstSample.value,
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
    const sample = createAbsoluteRoot("/work/sample");
    assert(sample.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const directoriesRemove = vi.fn<DirectoryRemovalPort["remove"]>();

    const leftovers = removeTargetCopy({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "target-copy-unremoved",
              directory: sample.value,
              command: { kind: "exited", status: 128, output: "fatal" },
            },
          }),
        },
        directories: { remove: directoriesRemove },
      },
      repo: repoRoot.value,
      copy: sample.value,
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
    const sample = createAbsoluteRoot("/work/sample");
    assert(sample.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");

    const leftovers = removeTargetCopy({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        directories: {
          remove: vi.fn<DirectoryRemovalPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "directory-unremoved", directory: sample.value, detail: "EBUSY" },
          }),
        },
      },
      repo: repoRoot.value,
      copy: sample.value,
    });

    expect(leftovers).toEqual([
      { kind: "directory-unremoved", directory: "/work/sample", detail: "EBUSY" },
    ]);
  });
});

describe("removeSample", () => {
  it("removes a written sample's copy, then its temporary folder outside the copy", () => {
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const firstSample = createAbsoluteRoot("/work/head/samples/0");
    assert(firstSample.outcome === "ok");
    const sampleTemporary = createAbsoluteRoot("/tmp/hone-4f2a");
    assert(sampleTemporary.outcome === "ok");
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
      repo: repoRoot.value,
      sample: {
        kind: "written",
        copy: firstSample.value,
        temporaryFolder: sampleTemporary.value,
        setUpMilliseconds: 2_000,
      },
    });

    expect({ leftovers, removed: directoriesRemove.mock.calls }).toEqual({
      leftovers: [],
      removed: [[{ directory: "/work/head/samples/0" }], [{ directory: "/tmp/hone-4f2a" }]],
    });
  });

  it("reports a temporary folder it could not remove after the copy's own leftover", () => {
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const firstSample = createAbsoluteRoot("/work/head/samples/0");
    assert(firstSample.outcome === "ok");
    const sampleTemporary = createAbsoluteRoot("/tmp/hone-4f2a");
    assert(sampleTemporary.outcome === "ok");
    const directoriesRemove = vi.fn<DirectoryRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "directory-unremoved", directory: sampleTemporary.value, detail: "EBUSY" },
    });

    const leftovers = removeSample({
      ports: {
        copies: {
          remove: vi.fn<TargetCopyPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "target-copy-unremoved",
              directory: firstSample.value,
              command: { kind: "exited", status: 128, output: "fatal" },
            },
          }),
        },
        directories: { remove: directoriesRemove },
      },
      repo: repoRoot.value,
      sample: {
        kind: "written",
        copy: firstSample.value,
        temporaryFolder: sampleTemporary.value,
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
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const firstSample = createAbsoluteRoot("/work/head/samples/0");
    assert(firstSample.outcome === "ok");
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
      repo: repoRoot.value,
      sample: {
        kind: "unwritten",
        copy: firstSample.value,
        refusal: { side: "head", failure: { kind: "lockfile-missing" } },
      },
    });

    expect({ leftovers, removed: directoriesRemove.mock.calls }).toEqual({
      leftovers: [],
      removed: [[{ directory: "/work/head/samples/0" }]],
    });
  });
});
