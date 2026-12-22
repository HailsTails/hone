import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { countOxlintLaunches, type LaunchCountStages } from "./count-oxlint-launches.ts";

const RESOLVED_HONE = "/work/side/node_modules/hone";
const TREES = { baseline: "4b825dc6", head: "9c1185a5" };

describe("countOxlintLaunches", () => {
  it("counts nothing, and writes no sample, when the sample runs no check on oxlint", () => {
    const roots = everyOk({
      entries: ["/b", "/b/hone.js", "/h", "/h/hone.js", "/r"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, head, headEntry, repoRoot] = roots.value;
    const writeSample = vi.fn<LaunchCountStages["writeSample"]>();
    const countLaunches = vi.fn<LaunchCountStages["countLaunches"]>();

    const counts = countOxlintLaunches({
      stages: {
        writeSample,
        countLaunches,
        removeSample: vi.fn<LaunchCountStages["removeSample"]>(),
      },
      repo: repoRoot,
      installs: {
        baseline: { directory: baseline, command: baselineEntry, resolvedHone: RESOLVED_HONE },
        head: { directory: head, command: headEntry, resolvedHone: RESOLVED_HONE },
      },
      trees: TREES,
      baseRevision: "a4af1c897",
      sampleIndex: 5,
      engines: ["walker", "eslint"],
    });

    expect({
      counts,
      written: writeSample.mock.calls,
      counted: countLaunches.mock.calls,
    }).toEqual({
      counts: { launches: { outcome: "ok", value: { counted: "not-applicable" } }, leftovers: [] },
      written: [],
      counted: [],
    });
  });

  it("counts each side's launches in its own sample, then removes it", () => {
    const roots = everyOk({
      entries: ["/b", "/b/hone.js", "/h", "/h/hone.js", "/s", "/t", "/r"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, head, headEntry, sample, sampleTemporary, repoRoot] =
      roots.value;
    const writeSample = vi.fn<LaunchCountStages["writeSample"]>().mockReturnValue({
      kind: "written",
      copy: sample,
      temporaryFolder: sampleTemporary,
      setUpMilliseconds: 2_000,
    });
    const countLaunches = vi.fn<LaunchCountStages["countLaunches"]>();
    countLaunches.mockReturnValueOnce({ outcome: "ok", value: 23 });
    countLaunches.mockReturnValueOnce({ outcome: "ok", value: 21 });
    const removeSample = vi.fn<LaunchCountStages["removeSample"]>().mockReturnValue([]);

    const counts = countOxlintLaunches({
      stages: { writeSample, countLaunches, removeSample },
      repo: repoRoot,
      installs: {
        baseline: { directory: baseline, command: baselineEntry, resolvedHone: RESOLVED_HONE },
        head: { directory: head, command: headEntry, resolvedHone: RESOLVED_HONE },
      },
      trees: TREES,
      baseRevision: "a4af1c897",
      sampleIndex: 5,
      engines: ["walker", "oxlint"],
    });

    expect({
      counts,
      counted: countLaunches.mock.calls,
      removed: removeSample.mock.calls.length,
    }).toEqual({
      counts: {
        launches: {
          outcome: "ok",
          value: { counted: "counted", launches: { baseline: 23, head: 21 } },
        },
        leftovers: [],
      },
      counted: [
        [{ temporaryFolder: "/t", command: "/b/hone.js", repo: "/s", baseRevision: "a4af1c897" }],
        [{ temporaryFolder: "/t", command: "/h/hone.js", repo: "/s", baseRevision: "a4af1c897" }],
      ],
      removed: 2,
    });
  });

  it("writes each side's sample with that side's install and tree", () => {
    const roots = everyOk({
      entries: ["/b", "/b/hone.js", "/h", "/h/hone.js", "/s", "/t", "/r"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, head, headEntry, sample, sampleTemporary, repoRoot] =
      roots.value;
    const installs = {
      baseline: { directory: baseline, command: baselineEntry, resolvedHone: RESOLVED_HONE },
      head: { directory: head, command: headEntry, resolvedHone: RESOLVED_HONE },
    };
    const writeSample = vi.fn<LaunchCountStages["writeSample"]>().mockReturnValue({
      kind: "written",
      copy: sample,
      temporaryFolder: sampleTemporary,
      setUpMilliseconds: 2_000,
    });

    countOxlintLaunches({
      stages: {
        writeSample,
        countLaunches: vi
          .fn<LaunchCountStages["countLaunches"]>()
          .mockReturnValue({ outcome: "ok", value: 23 }),
        removeSample: vi.fn<LaunchCountStages["removeSample"]>().mockReturnValue([]),
      },
      repo: repoRoot,
      installs,
      trees: TREES,
      baseRevision: "a4af1c897",
      sampleIndex: 5,
      engines: ["walker", "oxlint"],
    });
    const written = writeSample.mock.calls;

    expect(written).toEqual([
      [
        {
          repo: "/r",
          side: "baseline",
          sampleIndex: 5,
          install: installs.baseline,
          tree: "4b825dc6",
        },
      ],
      [{ repo: "/r", side: "head", sampleIndex: 5, install: installs.head, tree: "9c1185a5" }],
    ]);
  });

  it("names the side whose count failed, keeps its leftovers, and counts no further", () => {
    const roots = everyOk({
      entries: [
        "/work/baseline",
        "/work/baseline/hone.js",
        "/work/samples/5",
        "/work/samples/5/.tmp",
        "/work/large-repo",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, sample, sampleTemporary, repoRoot] = roots.value;
    const install = { directory: baseline, command: baselineEntry, resolvedHone: RESOLVED_HONE };
    const writeSample = vi.fn<LaunchCountStages["writeSample"]>().mockReturnValue({
      kind: "written",
      copy: sample,
      temporaryFolder: sampleTemporary,
      setUpMilliseconds: 2_000,
    });

    const counts = countOxlintLaunches({
      stages: {
        writeSample,
        countLaunches: vi.fn<LaunchCountStages["countLaunches"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "check-exited", status: 2, output: "crash" },
        }),
        removeSample: vi
          .fn<LaunchCountStages["removeSample"]>()
          .mockReturnValue([{ kind: "directory-unremoved", directory: sample, detail: "EBUSY" }]),
      },
      repo: repoRoot,
      installs: { baseline: install, head: install },
      trees: TREES,
      baseRevision: "a4af1c897",
      sampleIndex: 5,
      engines: ["walker", "oxlint"],
    });

    expect({ counts, written: writeSample.mock.calls.length }).toEqual({
      counts: {
        launches: {
          outcome: "failed",
          error: {
            kind: "uncounted",
            side: "baseline",
            failure: { kind: "check-exited", status: 2, output: "crash" },
          },
        },
        leftovers: [{ kind: "directory-unremoved", directory: "/work/samples/5", detail: "EBUSY" }],
      },
      written: 1,
    });
  });

  it("removes a sample it could not finish writing, and counts nothing in it", () => {
    const roots = everyOk({
      entries: ["/work/head", "/work/head/hone.js", "/work/samples/5", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [head, headEntry, sample, repoRoot] = roots.value;
    const install = { directory: head, command: headEntry, resolvedHone: RESOLVED_HONE };
    const countLaunches = vi.fn<LaunchCountStages["countLaunches"]>();
    const removeSample = vi.fn<LaunchCountStages["removeSample"]>().mockReturnValue([]);

    const counts = countOxlintLaunches({
      stages: {
        writeSample: vi.fn<LaunchCountStages["writeSample"]>().mockReturnValue({
          kind: "unwritten",
          copy: sample,
          refusal: { side: "baseline", failure: { kind: "lockfile-missing" } },
        }),
        countLaunches,
        removeSample,
      },
      repo: repoRoot,
      installs: { baseline: install, head: install },
      trees: TREES,
      baseRevision: "a4af1c897",
      sampleIndex: 5,
      engines: ["walker", "oxlint"],
    });

    expect({
      counts,
      counted: countLaunches.mock.calls,
      removed: removeSample.mock.calls,
    }).toEqual({
      counts: {
        launches: {
          outcome: "failed",
          error: {
            kind: "unprepared",
            refusal: { side: "baseline", failure: { kind: "lockfile-missing" } },
          },
        },
        leftovers: [],
      },
      counted: [],
      removed: [
        [
          {
            repo: "/work/large-repo",
            sample: {
              kind: "unwritten",
              copy: "/work/samples/5",
              refusal: { side: "baseline", failure: { kind: "lockfile-missing" } },
            },
          },
        ],
      ],
    });
  });

  it("removes nothing when no sample could be placed", () => {
    const roots = everyOk({
      entries: ["/work/head", "/work/head/hone.js", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [head, headEntry, repoRoot] = roots.value;
    const install = { directory: head, command: headEntry, resolvedHone: RESOLVED_HONE };
    const removeSample = vi.fn<LaunchCountStages["removeSample"]>();

    const counts = countOxlintLaunches({
      stages: {
        writeSample: vi.fn<LaunchCountStages["writeSample"]>().mockReturnValue({
          kind: "unplaced",
          refusal: { side: "baseline", failure: { kind: "target-copy-unresolved", path: "s/5" } },
        }),
        countLaunches: vi.fn<LaunchCountStages["countLaunches"]>(),
        removeSample,
      },
      repo: repoRoot,
      installs: { baseline: install, head: install },
      trees: TREES,
      baseRevision: "a4af1c897",
      sampleIndex: 5,
      engines: ["walker", "oxlint"],
    });

    expect({ counts, removed: removeSample.mock.calls }).toEqual({
      counts: {
        launches: {
          outcome: "failed",
          error: {
            kind: "unprepared",
            refusal: {
              side: "baseline",
              failure: { kind: "target-copy-unresolved", path: "s/5" },
            },
          },
        },
        leftovers: [],
      },
      removed: [],
    });
  });

  it("keeps the baseline's leftovers when the head's count fails", () => {
    const roots = everyOk({
      entries: [
        "/work/head",
        "/work/head/hone.js",
        "/work/samples/5",
        "/work/samples/5/.tmp",
        "/work/large-repo",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [head, headEntry, sample, sampleTemporary, repoRoot] = roots.value;
    const install = { directory: head, command: headEntry, resolvedHone: RESOLVED_HONE };
    const countLaunches = vi.fn<LaunchCountStages["countLaunches"]>();
    countLaunches.mockReturnValueOnce({ outcome: "ok", value: 23 });
    countLaunches.mockReturnValueOnce({ outcome: "failed", error: { kind: "cpu-time-missing" } });
    const removeSample = vi.fn<LaunchCountStages["removeSample"]>();
    removeSample.mockReturnValueOnce([
      { kind: "directory-unremoved", directory: sample, detail: "EBUSY" },
    ]);
    removeSample.mockReturnValueOnce([]);

    const counts = countOxlintLaunches({
      stages: {
        writeSample: vi.fn<LaunchCountStages["writeSample"]>().mockReturnValue({
          kind: "written",
          copy: sample,
          temporaryFolder: sampleTemporary,
          setUpMilliseconds: 2_000,
        }),
        countLaunches,
        removeSample,
      },
      repo: repoRoot,
      installs: { baseline: install, head: install },
      trees: TREES,
      baseRevision: "a4af1c897",
      sampleIndex: 5,
      engines: ["walker", "oxlint"],
    });

    expect(counts).toEqual({
      launches: {
        outcome: "failed",
        error: { kind: "uncounted", side: "head", failure: { kind: "cpu-time-missing" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: "/work/samples/5", detail: "EBUSY" }],
    });
  });
});
