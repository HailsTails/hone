import { describe, expect, it, vi } from "vitest";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { createConfirmedTag, runReleaseTag } from "./release-tag.ts";

const COMMIT = "d32d2530312c64d2938aeab5753737e89f972e48";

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

describe("createConfirmedTag", () => {
  it("confirms the tag when the remote's tag names this run's commit", () => {
    const confirmed = createConfirmedTag({
      tag: "v0.1.0-pre.7",
      commit: COMMIT,
      remoteTags: `${COMMIT}\trefs/tags/v0.1.0-pre.7`,
    });

    expect(confirmed).toEqual({ outcome: "ok", value: "v0.1.0-pre.7" });
  });

  it("refuses with the tag and both commits when the remote's tag names another commit", () => {
    const otherCommit = "5c9edb1f0e0b2f5a0d6f3c1e9a8b7c6d5e4f3a2b";

    const confirmed = createConfirmedTag({
      tag: "v0.1.0-pre.7",
      commit: COMMIT,
      remoteTags: `${otherCommit}\trefs/tags/v0.1.0-pre.7`,
    });

    expect(confirmed).toEqual({
      outcome: "failed",
      error: {
        kind: "tag-names-other-commit",
        tag: "v0.1.0-pre.7",
        tagCommit: "5c9edb1f0e0b2f5a0d6f3c1e9a8b7c6d5e4f3a2b",
        commit: COMMIT,
      },
    });
  });

  it("refuses with the tag when the remote has no such tag", () => {
    const confirmed = createConfirmedTag({
      tag: "v0.1.0-pre.7",
      commit: COMMIT,
      remoteTags: `${COMMIT}\trefs/tags/v0.1.0-pre.6`,
    });

    expect(confirmed).toEqual({
      outcome: "failed",
      error: { kind: "tag-absent", tag: "v0.1.0-pre.7" },
    });
  });

  it("refuses with the line when it cannot read the remote's tags", () => {
    const confirmed = createConfirmedTag({
      tag: "v0.1.0-pre.7",
      commit: COMMIT,
      remoteTags: "v0.1.0-pre.7",
    });

    expect(confirmed).toEqual({
      outcome: "failed",
      error: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.7" },
    });
  });
});

describe("runReleaseTag confirming the release's tag", () => {
  it("exits 0 saying the release is recorded when the remote's tag names this run's commit", () => {
    const output = runWith({
      arguments: ["v0.1.0-pre.7", COMMIT, `${COMMIT}\trefs/tags/v0.1.0-pre.7`],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: "release-tag: the remote's tag v0.1.0-pre.7 names this run's commit, so the release is recorded where it was built.\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("exits 1 printing the refusal when the remote has no such tag", () => {
    const output = runWith({
      arguments: ["v0.1.0-pre.7", COMMIT, `${COMMIT}\trefs/tags/v0.1.0-pre.6`],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: "release-tag: the remote has no tag v0.1.0-pre.7 after the release was created, so nothing is staged on npm.\n",
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });
});

describe("runReleaseTag refusing its input", () => {
  it.each([
    { refusal: "the tag is empty", tagArguments: ["", COMMIT, ""] },
    { refusal: "the commit is empty", tagArguments: ["v0.1.0-pre.7", "", ""] },
    { refusal: "an argument is missing", tagArguments: ["v0.1.0-pre.7", COMMIT] },
    { refusal: "an argument is left over", tagArguments: ["v0.1.0-pre.7", COMMIT, "", "more"] },
  ])("exits 2 with its usage when $refusal", ({ tagArguments }) => {
    const output = runWith({ arguments: tagArguments });

    expect(output).toEqual({
      writes: [],
      errors: [[{ text: "usage: release-tag <tag> <commit> <git ls-remote tags>\n" }]],
      exits: [[{ code: 2 }]],
    });
  });
});
