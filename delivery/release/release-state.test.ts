import { describe, expect, it, vi } from "vitest";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { createReleaseState, runReleaseState } from "./release-state.ts";

const createManifest = (version: string): string =>
  `{\n  "name": "tooled",\n  "version": "${version}"\n}`;

const COMMIT = "d32d2530312c64d2938aeab5753737e89f972e48";

const RELEASED_TAGS = `${COMMIT}\trefs/tags/v0.1.0-pre.5\n${COMMIT}\trefs/tags/v0.1.0-pre.6`;

const processWith = (request: { readonly arguments: readonly string[] }): ProcessPort => ({
  arguments: request.arguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

const runWith = (request: { readonly arguments: readonly string[] }) => {
  const processPort = processWith(request);
  runReleaseState({ process: processPort });
  return {
    writes: vi.mocked(processPort.writeOut).mock.calls,
    errors: vi.mocked(processPort.writeError).mock.calls,
    exits: vi.mocked(processPort.exitWith).mock.calls,
  };
};

describe("createReleaseState deciding the state", () => {
  it("releases a version this push changed to when the remote has no tag for it", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("0.1.0-pre.7"),
      previousManifest: createManifest("0.1.0-pre.6"),
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "ok",
      value: { tag: "v0.1.0-pre.7", state: "unreleased" },
    });
  });

  it.each([
    { previous: "0.1.0-pre.7", version: "1.0.0", tag: "v1.0.0" },
    { previous: "1.0.0", version: "1.0.1-pre.1", tag: "v1.0.1-pre.1" },
    { previous: "1.0.1-pre.1", version: "1.0.1", tag: "v1.0.1" },
  ])("releases $version after $previous", ({ previous, version, tag }) => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest(version),
      previousManifest: createManifest(previous),
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "ok",
      value: { tag, state: "unreleased" },
    });
  });

  it("releases nothing when this push leaves the version as it was, even when that version has no tag", () => {
    const unreleasedManifest = createManifest("0.1.0-pre.7");

    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: unreleasedManifest,
      previousManifest: unreleasedManifest,
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "ok",
      value: { tag: "v0.1.0-pre.7", state: "version-unchanged" },
    });
  });

  it("releases nothing when the version's tag already names this push's commit, as on a re-run after the release", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("0.1.0-pre.6"),
      previousManifest: createManifest("0.1.0-pre.5"),
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "ok",
      value: { tag: "v0.1.0-pre.6", state: "already-released" },
    });
  });

  it("refuses when the version's tag names another commit, so a tag made outside the workflow cannot pass for its release", () => {
    const otherCommit = "5c9edb1f0e0b2f5a0d6f3c1e9a8b7c6d5e4f3a2b";

    const releaseState = createReleaseState({
      commit: otherCommit,
      manifest: createManifest("0.1.0-pre.6"),
      previousManifest: createManifest("0.1.0-pre.5"),
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "failed",
      error: {
        kind: "tag-names-other-commit",
        tag: "v0.1.0-pre.6",
        tagCommit: COMMIT,
        commit: "5c9edb1f0e0b2f5a0d6f3c1e9a8b7c6d5e4f3a2b",
        version: "0.1.0-pre.6",
      },
    });
  });

  it("releases the first version when the remote has no tags at all", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("1.0.0"),
      previousManifest: createManifest("0.1.0-pre.6"),
      remoteTags: "",
    });

    expect(releaseState).toEqual({
      outcome: "ok",
      value: { tag: "v1.0.0", state: "unreleased" },
    });
  });

  it("does not take a tag that only starts with the version's tag as its release", () => {
    const nearMissTags = `${COMMIT}\trefs/tags/v1.0.0-pre.1\n${COMMIT}\trefs/tags/v1.0.0.backup\n${COMMIT}\trefs/tags/release-v1.0.0`;

    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("1.0.0"),
      previousManifest: createManifest("0.1.0-pre.6"),
      remoteTags: nearMissTags,
    });

    expect(releaseState).toEqual({ outcome: "ok", value: { tag: "v1.0.0", state: "unreleased" } });
  });
});

describe("createReleaseState refusing what it cannot decide", () => {
  it("refuses a changed version that is not major.minor.patch with an optional -<identifier>.<number>", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("1.0"),
      previousManifest: createManifest("0.1.0-pre.6"),
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "failed",
      error: { kind: "version-unreleasable", version: "1.0" },
    });
  });

  it("refuses an unchanged version that is not major.minor.patch with an optional -<identifier>.<number>", () => {
    const shortManifest = createManifest("1.0");

    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: shortManifest,
      previousManifest: shortManifest,
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "failed",
      error: { kind: "version-unreleasable", version: "1.0" },
    });
  });

  it("refuses a manifest without a readable version", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: "{}",
      previousManifest: createManifest("0.1.0-pre.6"),
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-version-unread",
        manifest: "pushed",
        failure: { kind: "manifest-invalid", detail: expect.stringContaining("version") },
      },
    });
  });

  it("refuses the previous manifest without a readable version", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("0.1.0-pre.7"),
      previousManifest: "not json",
      remoteTags: RELEASED_TAGS,
    });

    expect(releaseState).toEqual({
      outcome: "failed",
      error: {
        kind: "manifest-version-unread",
        manifest: "previous",
        failure: { kind: "manifest-invalid", detail: expect.stringContaining("not json") },
      },
    });
  });

  it("refuses remote tags it cannot read as git ls-remote lines", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("0.1.0-pre.7"),
      previousManifest: createManifest("0.1.0-pre.6"),
      remoteTags: "v0.1.0-pre.6",
    });

    expect(releaseState).toEqual({
      outcome: "failed",
      error: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.6" },
    });
  });

  it("refuses the one remote tag line it cannot read among lines it can, naming only that line", () => {
    const releaseState = createReleaseState({
      commit: COMMIT,
      manifest: createManifest("0.1.0-pre.7"),
      previousManifest: createManifest("0.1.0-pre.6"),
      remoteTags:
        "d32d2530312c64d2938aeab5753737e89f972e48\trefs/tags/v0.1.0-pre.5\nv0.1.0-pre.6\nd32d2530312c64d2938aeab5753737e89f972e48\trefs/tags/v0.1.0-pre.6",
    });

    expect(releaseState).toEqual({
      outcome: "failed",
      error: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.6" },
    });
  });
});

describe("runReleaseState printing a state", () => {
  it("prints the tag and state as workflow outputs, says why on standard error and exits 0", () => {
    const output = runWith({
      arguments: [
        COMMIT,
        createManifest("0.1.0-pre.7"),
        createManifest("0.1.0-pre.6"),
        RELEASED_TAGS,
      ],
    });

    expect(output).toEqual({
      writes: [[{ text: "tag=v0.1.0-pre.7\nstate=unreleased\n" }]],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-state: [^\n]*\b0\.1\.0-pre\.7\b[^\n]*\bv0\.1\.0-pre\.7\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("says this push releases nothing when the version is unchanged, and exits 0", () => {
    const releasedManifest = createManifest("0.1.0-pre.6");

    const output = runWith({
      arguments: [COMMIT, releasedManifest, releasedManifest, RELEASED_TAGS],
    });

    expect(output).toEqual({
      writes: [[{ text: "tag=v0.1.0-pre.6\nstate=version-unchanged\n" }]],
      errors: [
        [
          {
            text: expect.stringMatching(/^release-state: [^\n]*\b0\.1\.0-pre\.6\b/u),
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("says this push releases nothing when the version is already released at this commit, and exits 0", () => {
    const output = runWith({
      arguments: [
        COMMIT,
        createManifest("0.1.0-pre.6"),
        createManifest("0.1.0-pre.5"),
        RELEASED_TAGS,
      ],
    });

    expect(output).toEqual({
      writes: [[{ text: "tag=v0.1.0-pre.6\nstate=already-released\n" }]],
      errors: [
        [
          {
            text: expect.stringMatching(
              /^release-state: [^\n]*\bv0\.1\.0-pre\.6\b[^\n]*\b0\.1\.0-pre\.6\b/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });
});

describe("why runReleaseState releases or releases nothing", () => {
  it("says something different for each state of one version", () => {
    const manifest = createManifest("0.1.0-pre.6");
    const earlierManifest = createManifest("0.1.0-pre.5");

    const unchanged = runWith({ arguments: [COMMIT, manifest, manifest, RELEASED_TAGS] });
    const released = runWith({ arguments: [COMMIT, manifest, earlierManifest, RELEASED_TAGS] });
    const unreleased = runWith({ arguments: [COMMIT, manifest, earlierManifest, ""] });

    expect(unchanged.errors).not.toEqual(released.errors);
    expect(unchanged.errors).not.toEqual(unreleased.errors);
    expect(released.errors).not.toEqual(unreleased.errors);
  });
});

describe("runReleaseState refusing", () => {
  it("exits 1 printing the refusal when it cannot decide", () => {
    const output = runWith({
      arguments: [COMMIT, createManifest("1.0"), createManifest("0.1.0-pre.6"), RELEASED_TAGS],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: "release-state: package.json's version 1.0 is not one this workflow releases: major.minor.patch, optionally followed by -<identifier>.<number>\n",
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("prints no workflow output for an unchanged version that would inject lines into it, and exits 1", () => {
    const injected =
      '{\n  "name": "tooled",\n  "version": "0.1.0-pre.6\\ntag=v9.9.9\\nstate=unreleased\\nx<<state=version-unchanged"\n}';

    const output = runWith({
      arguments: [COMMIT, injected, injected, RELEASED_TAGS],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: "release-state: package.json's version 0.1.0-pre.6\ntag=v9.9.9\nstate=unreleased\nx<<state=version-unchanged is not one this workflow releases: major.minor.patch, optionally followed by -<identifier>.<number>\n",
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("exits 2 with its usage when the commit is empty", () => {
    const output = runWith({
      arguments: ["", createManifest("0.1.0-pre.7"), createManifest("0.1.0-pre.6"), RELEASED_TAGS],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: "usage: release-state <commit> <package.json> <previous package.json> <git ls-remote tags>\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("exits 2 with its usage when an argument is missing", () => {
    const output = runWith({
      arguments: [COMMIT, createManifest("0.1.0-pre.7"), createManifest("0.1.0-pre.6")],
    });

    expect(output).toEqual({
      writes: [],
      errors: [
        [
          {
            text: "usage: release-state <commit> <package.json> <previous package.json> <git ls-remote tags>\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });
});
