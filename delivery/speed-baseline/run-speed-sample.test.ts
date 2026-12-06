import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { runSpeedSample, type SampleStages } from "./run-speed-sample.ts";

const THIRD_SAMPLE_PATHS = [
  "/work/head",
  "/work/head/hone.js",
  "/work/head/samples/2",
  "/work/head/samples/2/.tmp",
  "/work/large-repo",
] as const;

const FIRST_SAMPLE_PATHS = [
  "/work/head",
  "/work/head/hone.js",
  "/work/head/samples/0",
  "/work/head/samples/0/.tmp",
  "/work/large-repo",
] as const;

describe("runSpeedSample", () => {
  it("prepares the sample, times it with the side's command, then removes it", () => {
    const roots = everyOk({ entries: THIRD_SAMPLE_PATHS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [head, headEntry, thirdSample, sampleTemporary, repoRoot] = roots.value;
    const times = {
      cold: { cpuMicroseconds: 100, wallMilliseconds: 10 },
      warm: { cpuMicroseconds: 50, wallMilliseconds: 5 },
    };
    const install = {
      directory: head,
      command: headEntry,
      resolvedHone: "/work/head/node_modules/hone",
    };
    const writeSample = vi.fn<SampleStages["writeSample"]>().mockReturnValue({
      kind: "written",
      copy: thirdSample,
      temporaryFolder: sampleTemporary,
      setUpMilliseconds: 2_000,
    });
    const runTimedChecks = vi
      .fn<SampleStages["runTimedChecks"]>()
      .mockReturnValue({ outcome: "ok", value: times });
    const removeSample = vi.fn<SampleStages["removeSample"]>().mockReturnValue([]);

    const sample = runSpeedSample({
      stages: { writeSample, runTimedChecks, removeSample },
      repo: repoRoot,
      side: "head",
      sampleIndex: 2,
      install,
      tree: "4b825dc6",
      baseRevision: "a4af1c897",
    });

    expect({
      sample,
      prepared: writeSample.mock.calls,
      timed: runTimedChecks.mock.calls,
      removed: removeSample.mock.calls,
    }).toEqual({
      sample: { kind: "measured", times, setUpMilliseconds: 2_000, leftovers: [] },
      prepared: [
        [{ repo: "/work/large-repo", side: "head", sampleIndex: 2, install, tree: "4b825dc6" }],
      ],
      timed: [
        [
          {
            temporaryFolder: "/work/head/samples/2/.tmp",
            command: "/work/head/hone.js",
            copy: "/work/head/samples/2",
            baseRevision: "a4af1c897",
          },
        ],
      ],
      removed: [[{ repo: "/work/large-repo", copy: "/work/head/samples/2" }]],
    });
  });

  it("removes the sample, keeping what it could not remove, when its check fails", () => {
    const roots = everyOk({ entries: FIRST_SAMPLE_PATHS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [head, headEntry, firstSample, sampleTemporary, repoRoot] = roots.value;
    const install = {
      directory: head,
      command: headEntry,
      resolvedHone: "/work/head/node_modules/hone",
    };
    const sample = runSpeedSample({
      stages: {
        writeSample: vi.fn<SampleStages["writeSample"]>().mockReturnValue({
          kind: "written",
          copy: firstSample,
          temporaryFolder: sampleTemporary,
          setUpMilliseconds: 2_000,
        }),
        runTimedChecks: vi.fn<SampleStages["runTimedChecks"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "check-exited", status: 2, output: "crash" },
        }),
        removeSample: vi.fn<SampleStages["removeSample"]>().mockReturnValue([
          {
            kind: "directory-unremoved",
            directory: firstSample,
            detail: "EBUSY",
          },
        ]),
      },
      repo: repoRoot,
      side: "head",
      sampleIndex: 0,
      install,
      tree: "4b825dc6",
      baseRevision: "a4af1c897",
    });

    expect(sample).toEqual({
      kind: "check-failed",
      failure: { kind: "check-exited", status: 2, output: "crash" },
      leftovers: [
        { kind: "directory-unremoved", directory: "/work/head/samples/0", detail: "EBUSY" },
      ],
    });
  });

  it("removes a sample it refused to time, and times nothing", () => {
    const roots = everyOk({
      entries: [
        "/work/head",
        "/work/head/hone.js",
        "/work/head/samples/0",
        "/work/large-repo",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [head, headEntry, firstSample, repoRoot] = roots.value;
    const install = {
      directory: head,
      command: headEntry,
      resolvedHone: "/work/head/node_modules/hone",
    };
    const runTimedChecks = vi.fn<SampleStages["runTimedChecks"]>();
    const removeSample = vi.fn<SampleStages["removeSample"]>().mockReturnValue([]);

    const sample = runSpeedSample({
      stages: {
        writeSample: vi.fn<SampleStages["writeSample"]>().mockReturnValue({
          kind: "unwritten",
          copy: firstSample,
          refusal: {
            side: "head",
            failure: { kind: "package-manifest-unresolved", detail: "missing" },
          },
        }),
        runTimedChecks,
        removeSample,
      },
      repo: repoRoot,
      side: "head",
      sampleIndex: 0,
      install,
      tree: "4b825dc6",
      baseRevision: "a4af1c897",
    });

    expect({ sample, timed: runTimedChecks.mock.calls, removed: removeSample.mock.calls }).toEqual({
      sample: {
        kind: "unprepared",
        refusal: {
          side: "head",
          failure: { kind: "package-manifest-unresolved", detail: "missing" },
        },
        leftovers: [],
      },
      timed: [],
      removed: [[{ repo: "/work/large-repo", copy: "/work/head/samples/0" }]],
    });
  });

  it("removes nothing when no sample worktree could be placed", () => {
    const roots = everyOk({
      entries: ["/work/head", "/work/head/hone.js", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [head, headEntry, repoRoot] = roots.value;
    const install = {
      directory: head,
      command: headEntry,
      resolvedHone: "/work/head/node_modules/hone",
    };
    const removeSample = vi.fn<SampleStages["removeSample"]>();

    const sample = runSpeedSample({
      stages: {
        writeSample: vi.fn<SampleStages["writeSample"]>().mockReturnValue({
          kind: "unplaced",
          refusal: { side: "head", failure: { kind: "target-copy-unresolved", path: "samples/0" } },
        }),
        runTimedChecks: vi.fn<SampleStages["runTimedChecks"]>(),
        removeSample,
      },
      repo: repoRoot,
      side: "head",
      sampleIndex: 0,
      install,
      tree: "4b825dc6",
      baseRevision: "a4af1c897",
    });

    expect({ sample, removed: removeSample.mock.calls }).toEqual({
      sample: {
        kind: "unprepared",
        refusal: { side: "head", failure: { kind: "target-copy-unresolved", path: "samples/0" } },
        leftovers: [],
      },
      removed: [],
    });
  });
});
