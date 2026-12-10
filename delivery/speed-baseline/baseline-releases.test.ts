import { describe, expect, it, vi } from "vitest";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { mapTagsToBaselineReleaseTags, runBaselineReleases } from "./baseline-releases.ts";

describe("mapTagsToBaselineReleaseTags", () => {
  it("keeps only stable release tags, newest first, even where a pre-release is listed above its own stable version", () => {
    const tags = ["v3.0.0-pre.4", "v3.0.0", "v2.3.0", "v3.1.0-pre.1", "v2.0.0-pre.6"];

    const baselineTags = mapTagsToBaselineReleaseTags({ tags });

    expect(baselineTags).toEqual(["v3.0.0", "v2.3.0"]);
  });

  it("names no baseline while every release is a pre-release", () => {
    const tags = ["v3.0.0-pre.2", "v3.0.0-pre.1"];

    const baselineTags = mapTagsToBaselineReleaseTags({ tags });

    expect(baselineTags).toEqual([]);
  });
});

describe("runBaselineReleases", () => {
  it("prints the stable release tags from a git tag list one per line and exits 0", () => {
    const processPort: ProcessPort = {
      arguments: ["v3.0.0-pre.4\nv2.3.0\nv2.10.0\n"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };

    runBaselineReleases({ process: processPort });

    const output = {
      writes: vi.mocked(processPort.writeOut).mock.calls,
      errors: vi.mocked(processPort.writeError).mock.calls,
      exits: vi.mocked(processPort.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [[{ text: "v2.10.0\nv2.3.0\n" }]],
      errors: [],
      exits: [[{ code: 0 }]],
    });
  });

  it("exits 2 with its usage on standard error when it is not given exactly one tag list", () => {
    const processPort: ProcessPort = {
      arguments: [],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };

    runBaselineReleases({ process: processPort });

    const output = {
      writes: vi.mocked(processPort.writeOut).mock.calls,
      errors: vi.mocked(processPort.writeError).mock.calls,
      exits: vi.mocked(processPort.exitWith).mock.calls,
    };

    expect(output).toEqual({
      writes: [],
      errors: [[{ text: "usage: baseline-releases <git tag list>\n" }]],
      exits: [[{ code: 2 }]],
    });
  });
});
