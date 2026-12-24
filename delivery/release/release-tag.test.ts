import { describe, expect, it, vi } from "vitest";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { runReleaseTag } from "./release-tag.ts";

const COMMIT = "d32d2530312c64d2938aeab5753737e89f972e48";

const USAGE = "usage: release-tag <tag> <commit> <git ls-remote tags>\n";

const runWith = (request: { readonly arguments: readonly string[] }) => {
  const processPort: ProcessPort = {
    arguments: request.arguments,
    writeOut: vi.fn<ProcessPort["writeOut"]>(),
    writeError: vi.fn<ProcessPort["writeError"]>(),
    exitWith: vi.fn<ProcessPort["exitWith"]>(),
  };
  runReleaseTag({ process: processPort });
  return {
    writes: vi.mocked(processPort.writeOut).mock.calls,
    errors: vi.mocked(processPort.writeError).mock.calls,
    exits: vi.mocked(processPort.exitWith).mock.calls,
  };
};

describe("runReleaseTag confirming the release's tag", () => {
  it("exits 0 when the remote's tag names this run's commit", () => {
    const output = runWith({
      arguments: ["v0.1.0-pre.7", COMMIT, `${COMMIT}\trefs/tags/v0.1.0-pre.7`],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: expect.stringMatching(/^release-tag: [^\n]*\bv0\.1\.0-pre\.7\b/u),
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("exits 1 naming the tag and both commits when the remote's tag names another commit", () => {
    const otherCommit = "5c9edb1f0e0b2f5a0d6f3c1e9a8b7c6d5e4f3a2b";

    const output = runWith({
      arguments: ["v0.1.0-pre.7", COMMIT, `${otherCommit}\trefs/tags/v0.1.0-pre.7`],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-tag: [^\n]*\bv0\.1\.0-pre\.7\b[^\n]*\b5c9edb1f0e0b2f5a0d6f3c1e9a8b7c6d5e4f3a2b\b[^\n]*\bd32d2530312c64d2938aeab5753737e89f972e48\b[^\n]*\bv0\.1\.0-pre\.7\b[^\n]*\bv0\.1\.0-pre\.7\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("exits 1 when the remote has no such tag", () => {
    const output = runWith({
      arguments: ["v0.1.0-pre.7", COMMIT, `${COMMIT}\trefs/tags/v0.1.0-pre.6`],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: expect.stringMatching(/^release-tag: [^\n]*\bv0\.1\.0-pre\.7\b/u),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });
});

describe("why runReleaseTag stages or stops", () => {
  it("says something different for a recorded release than for a missing tag", () => {
    const recorded = runWith({
      arguments: ["v0.1.0-pre.7", COMMIT, `${COMMIT}\trefs/tags/v0.1.0-pre.7`],
    });
    const missing = runWith({ arguments: ["v0.1.0-pre.7", COMMIT, ""] });

    expect(recorded.errors).not.toEqual(missing.errors);
  });
});

describe("runReleaseTag refusing its input", () => {
  it("exits 1 when it cannot read the remote's tags", () => {
    const output = runWith({ arguments: ["v0.1.0-pre.7", COMMIT, "v0.1.0-pre.7"] });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: expect.stringMatching(/^release-tag: [^\n"]*"v0\.1\.0-pre\.7"/u),
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("exits 2 with its usage when the commit is empty", () => {
    const output = runWith({
      arguments: ["v0.1.0-pre.7", "", `${COMMIT}\trefs/tags/v0.1.0-pre.7`],
    });

    expect(output).toEqual({
      writes: [],
      errors: [[{ text: USAGE }]],
      exits: [[{ code: 2 }]],
    });
  });

  it("exits 2 with its usage when an argument is missing", () => {
    const output = runWith({ arguments: ["v0.1.0-pre.7", COMMIT] });

    expect(output).toEqual({
      writes: [],
      errors: [[{ text: USAGE }]],
      exits: [[{ code: 2 }]],
    });
  });
});
