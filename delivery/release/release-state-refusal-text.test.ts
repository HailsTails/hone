import { describe, expect, it } from "vitest";

import { MANIFEST_FILE } from "./release-files.ts";
import { mapReleaseStateRefusalToText } from "./release-state-refusal-text.ts";
import type { ReleaseStateRefusal } from "./release-state.ts";

describe("mapReleaseStateRefusalToText", () => {
  it.each<{ readonly refusal: ReleaseStateRefusal; readonly pattern: RegExp }>([
    {
      refusal: { kind: "remote-tag-line-unread", line: "v0.1.0-pre.6" },
      pattern: /"v0\.1\.0-pre\.6"/u,
    },
    {
      refusal: {
        kind: "manifest-version-unread",
        manifest: "pushed",
        failure: { kind: "manifest-invalid", detail: "version: Required" },
      },
      pattern: /^(?!.*\bprevious\b).*\bversion: Required$/u,
    },
    {
      refusal: {
        kind: "manifest-version-unread",
        manifest: "previous",
        failure: { kind: "manifest-invalid", detail: "not json" },
      },
      pattern: /\bprevious\b.*\bnot json$/u,
    },
    {
      refusal: { kind: "version-unreleasable", version: "1.0" },
      pattern: /\s1\.0\s/u,
    },
    {
      refusal: {
        kind: "tag-names-other-commit",
        tag: "v0.1.0-pre.6",
        tagCommit: "d32d2530",
        commit: "5c9edb1f",
        version: "0.1.0-pre.6",
      },
      pattern: /\bv0\.1\.0-pre\.6\b.*\bd32d2530\b.*\b5c9edb1f\b.*\s0\.1\.0-pre\.6\b/u,
    },
  ])("puts $refusal.kind's data in its line", ({ refusal, pattern }) => {
    const printed = mapReleaseStateRefusalToText({ refusal });

    expect(printed).toMatch(pattern);
  });

  it.each<{ readonly refusal: ReleaseStateRefusal }>([
    {
      refusal: {
        kind: "manifest-version-unread",
        manifest: "pushed",
        failure: { kind: "manifest-invalid", detail: "x" },
      },
    },
    { refusal: { kind: "version-unreleasable", version: "1.0" } },
  ])("names the manifest $refusal.kind is about by its owner's name", ({ refusal }) => {
    const printed = mapReleaseStateRefusalToText({ refusal });

    expect(printed).toContain(MANIFEST_FILE);
  });
});
