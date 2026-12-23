import { describe, expect, it } from "vitest";

import { mapReleaseStateRefusalToText } from "./release-state-refusal-text.ts";
import type { ReleaseStateRefusal } from "./release-state.ts";

describe("mapReleaseStateRefusalToText", () => {
  it.each<{ readonly refusal: ReleaseStateRefusal; readonly text: string }>([
    {
      refusal: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.6" },
      text: 'cannot read the remote\'s tags: "v0.1.0-pre.6" is not a git ls-remote tag line',
    },
    {
      refusal: {
        kind: "manifest-version-unread",
        manifest: "pushed",
        failure: { kind: "manifest-invalid", detail: "version: Required" },
      },
      text: "package.json has no readable version: version: Required",
    },
    {
      refusal: {
        kind: "manifest-version-unread",
        manifest: "previous",
        failure: { kind: "manifest-invalid", detail: "not json" },
      },
      text: "the previous package.json has no readable version: not json",
    },
    {
      refusal: { kind: "version-unreleasable", version: "1.0" },
      text: "package.json's version 1.0 is not one this workflow releases: major.minor.patch, optionally followed by -<identifier>.<number>",
    },
    {
      refusal: {
        kind: "tag-names-other-commit",
        tag: "v0.1.0-pre.6",
        tagCommit: "d32d2530",
        commit: "5c9edb1f",
        version: "0.1.0-pre.6",
      },
      text: "the remote's tag v0.1.0-pre.6 names d32d2530, not this push's commit 5c9edb1f, so this push cannot release 0.1.0-pre.6: delete the tag if this workflow did not make it, or set package.json to a version with no tag.",
    },
  ])("words $refusal.kind with its data", ({ refusal, text }) => {
    const printed = mapReleaseStateRefusalToText({ refusal });

    expect(printed).toBe(text);
  });
});
