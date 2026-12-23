import { describe, expect, it } from "vitest";

import { mapReleaseTagRefusalToText } from "./release-tag-refusal-text.ts";
import type { ReleaseTagRefusal } from "./release-tag.ts";

describe("mapReleaseTagRefusalToText", () => {
  it.each<{ readonly refusal: ReleaseTagRefusal; readonly text: string }>([
    {
      refusal: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.7" },
      text: 'cannot read the remote\'s tags: "v0.1.0-pre.7" is not a git ls-remote tag line',
    },
    {
      refusal: { kind: "tag-absent", tag: "v0.1.0-pre.7" },
      text: "the remote has no tag v0.1.0-pre.7 after the release was created, so nothing is staged on npm.",
    },
    {
      refusal: {
        kind: "tag-names-other-commit",
        tag: "v0.1.0-pre.7",
        tagCommit: "5c9edb1f",
        commit: "d32d2530",
      },
      text: "the remote's tag v0.1.0-pre.7 names 5c9edb1f, not this run's commit d32d2530: the tag was made outside this workflow while it ran, and the GitHub release v0.1.0-pre.7 now holds this run's tarball on it. Nothing is staged on npm. Delete the GitHub release v0.1.0-pre.7, then release a new version with a new release pull request rather than re-running this run.",
    },
  ])("words $refusal.kind with its data", ({ refusal, text }) => {
    const printed = mapReleaseTagRefusalToText({ refusal });

    expect(printed).toBe(text);
  });
});
