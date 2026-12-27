import { describe, expect, it } from "vitest";

import { mapReleaseTagRefusalToText } from "./release-tag-refusal-text.ts";
import type { ReleaseTagRefusal } from "./release-tag.ts";

describe("mapReleaseTagRefusalToText", () => {
  it.each<{ readonly refusal: ReleaseTagRefusal; readonly pattern: RegExp }>([
    {
      refusal: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.7" },
      pattern: /"v0\.1\.0-pre\.7"/u,
    },
    {
      refusal: { kind: "tag-absent", tag: "v0.1.0-pre.7" },
      pattern: /\bv0\.1\.0-pre\.7\b/u,
    },
    {
      refusal: {
        kind: "tag-names-other-commit",
        tag: "v0.1.0-pre.7",
        tagCommit: "5c9edb1f",
        commit: "d32d2530",
      },
      pattern: /\bv0\.1\.0-pre\.7\b.*\b5c9edb1f\b.*\bd32d2530\b.*\bv0\.1\.0-pre\.7\b/u,
    },
  ])("puts $refusal.kind's data in its line", ({ refusal, pattern }) => {
    const printed = mapReleaseTagRefusalToText({ refusal });

    expect(printed).toMatch(pattern);
  });
});
