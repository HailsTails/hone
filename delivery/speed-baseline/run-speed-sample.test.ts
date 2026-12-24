import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { runSpeedSample, type SampleCheck, type SampleStages } from "./run-speed-sample.ts";
import type { SampleTimes } from "./speed-samples.ts";

const RESOLVED_HONE = "/work/head/node_modules/hone";

describe("runSpeedSample", () => {
  it("prepares the sample, checks it with the side's command, then removes it", () => {
    const head = createAbsoluteRoot("/h");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/h/hone.js");
    assert(headEntry.outcome === "ok");
    const thirdSample = createAbsoluteRoot("/s");
    assert(thirdSample.outcome === "ok");
    const sampleTemporary = createAbsoluteRoot("/t");
    assert(sampleTemporary.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/r");
    assert(repoRoot.outcome === "ok");
    const install = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: RESOLVED_HONE,
    };
    const cold = { cpuMicroseconds: 100, wallMilliseconds: 10 };
    const times = { cold, warm: { cpuMicroseconds: 50, wallMilliseconds: 5 } };
    const writeSample = vi.fn<SampleStages["writeSample"]>().mockReturnValue({
      kind: "written",
      copy: thirdSample.value,
      temporaryFolder: sampleTemporary.value,
      setUpMilliseconds: 2_000,
    });
    const check = vi.fn<SampleCheck<SampleTimes>>();
    check.mockReturnValue({ outcome: "ok", value: times });
    const removeSample = vi.fn<SampleStages["removeSample"]>().mockReturnValue([]);

    const sample = runSpeedSample({
      stages: { writeSample, removeSample },
      check,
      repo: repoRoot.value,
      side: "head",
      sampleIndex: 2,
      install,
      tree: "4b825dc6",
      baseRevision: "a4af1c897",
    });

    expect({
      sample,
      prepared: writeSample.mock.calls,
      checked: check.mock.calls,
      removed: removeSample.mock.calls,
    }).toEqual({
      sample: { kind: "measured", value: times, setUpMilliseconds: 2_000, leftovers: [] },
      prepared: [[{ repo: "/r", side: "head", sampleIndex: 2, install, tree: "4b825dc6" }]],
      checked: [
        [{ temporaryFolder: "/t", command: "/h/hone.js", copy: "/s", baseRevision: "a4af1c897" }],
      ],
      removed: [
        [
          {
            repo: "/r",
            sample: {
              kind: "written",
              copy: "/s",
              temporaryFolder: "/t",
              setUpMilliseconds: 2_000,
            },
          },
        ],
      ],
    });
  });

  it("removes the sample, keeping what it could not remove, when its check fails", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const firstSample = createAbsoluteRoot("/work/head/samples/0");
    assert(firstSample.outcome === "ok");
    const sampleTemporary = createAbsoluteRoot("/work/head/samples/0/.tmp");
    assert(sampleTemporary.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const install = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: RESOLVED_HONE,
    };

    const sample = runSpeedSample({
      stages: {
        writeSample: vi.fn<SampleStages["writeSample"]>().mockReturnValue({
          kind: "written",
          copy: firstSample.value,
          temporaryFolder: sampleTemporary.value,
          setUpMilliseconds: 2_000,
        }),
        removeSample: vi
          .fn<SampleStages["removeSample"]>()
          .mockReturnValue([
            { kind: "directory-unremoved", directory: firstSample.value, detail: "EBUSY" },
          ]),
      },
      check: vi.fn<SampleCheck<SampleTimes>>().mockReturnValue({
        outcome: "failed",
        error: { kind: "check-exited", status: 2, output: "crash" },
      }),
      repo: repoRoot.value,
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

  it("removes a sample it refused to check, and checks nothing", () => {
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
    const check = vi.fn<SampleCheck<SampleTimes>>();
    const removeSample = vi.fn<SampleStages["removeSample"]>().mockReturnValue([]);

    const sample = runSpeedSample({
      stages: {
        writeSample: vi.fn<SampleStages["writeSample"]>().mockReturnValue({
          kind: "unwritten",
          copy: firstSample.value,
          refusal: {
            side: "head",
            failure: { kind: "package-manifest-unresolved", detail: "missing" },
          },
        }),
        removeSample,
      },
      check,
      repo: repoRoot.value,
      side: "head",
      sampleIndex: 0,
      install,
      tree: "4b825dc6",
      baseRevision: "a4af1c897",
    });

    expect({ sample, checked: check.mock.calls, removed: removeSample.mock.calls }).toEqual({
      sample: {
        kind: "unprepared",
        refusal: {
          side: "head",
          failure: { kind: "package-manifest-unresolved", detail: "missing" },
        },
        leftovers: [],
      },
      checked: [],
      removed: [
        [
          {
            repo: "/work/large-repo",
            sample: {
              kind: "unwritten",
              copy: "/work/head/samples/0",
              refusal: {
                side: "head",
                failure: { kind: "package-manifest-unresolved", detail: "missing" },
              },
            },
          },
        ],
      ],
    });
  });

  it("removes nothing when no sample worktree could be placed", () => {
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
    const removeSample = vi.fn<SampleStages["removeSample"]>();

    const sample = runSpeedSample({
      stages: {
        writeSample: vi.fn<SampleStages["writeSample"]>().mockReturnValue({
          kind: "unplaced",
          refusal: { side: "head", failure: { kind: "target-copy-unresolved", path: "samples/0" } },
        }),
        removeSample,
      },
      check: vi.fn<SampleCheck<SampleTimes>>(),
      repo: repoRoot.value,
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
