import { describe, expect, it } from "vitest";

import { mapReleasePullRequestRefusalToText } from "./release-pull-request-refusal-text.ts";
import type { ReleasePullRequestRefusal } from "./release-pull-request.ts";

describe("mapReleasePullRequestRefusalToText", () => {
  it.each<{ readonly refusal: ReleasePullRequestRefusal; readonly text: string }>([
    {
      refusal: { kind: "script-unlocated", url: "file:///repo/x.ts", detail: "no such module" },
      text: "cannot locate the repository: no such module",
    },
    {
      refusal: {
        kind: "root-unresolved",
        failure: { kind: "working-directory-unusable", path: "/unusable/root" },
      },
      text: "cannot resolve the repository root /unusable/root",
    },
    {
      refusal: { kind: "file-unread", path: "/repo/CHANGELOG.md", detail: "ENOENT" },
      text: "cannot read /repo/CHANGELOG.md: ENOENT",
    },
    {
      refusal: {
        kind: "git-failed",
        failure: {
          kind: "git-failed",
          command: "git log",
          fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
        },
      },
      text: "git log failed: fatal: bad revision",
    },
    {
      refusal: { kind: "history-merged", tag: "v0.1.0-pre.3", merges: ["Merge one"] },
      text: 'the commits since v0.1.0-pre.3 include a merge commit, "Merge one", and a merge\'s other parent brings in changes this script cannot size from one line of subjects. Run it on a new branch at the tip of main, before anything is committed to it; if main itself holds a merge since the tag, prepare this release by hand.',
    },
    {
      refusal: { kind: "history-merged", tag: "v0.1.0-pre.3", merges: ["Merge one", "Merge two"] },
      text: 'the commits since v0.1.0-pre.3 include 2 merge commits, "Merge one", "Merge two", and a merge\'s other parent brings in changes this script cannot size from one line of subjects. Run it on a new branch at the tip of main, before anything is committed to it; if main itself holds a merge since the tag, prepare this release by hand.',
    },
    {
      refusal: { kind: "release-tag-missing" },
      text: "no release tag v<version> is merged into HEAD",
    },
    {
      refusal: { kind: "line-unchanged", tag: "v1.0.0" },
      text: "nothing is merged since v1.0.0, so the line has no change to size and there is nothing to release.",
    },
    {
      refusal: { kind: "channel-unchanged", tag: "v0.1.0-pre.3", channel: "pre-release" },
      text: "nothing is merged since v0.1.0-pre.3 and it stays on the pre-release channel, so there is nothing to release.",
    },
    {
      refusal: {
        kind: "manifest-version-unread",
        failure: { kind: "manifest-invalid", detail: "version: Required" },
      },
      text: "package.json has no readable version: version: Required",
    },
    {
      refusal: {
        kind: "manifest-version-moved",
        manifestVersion: "0.1.0-pre.4",
        tag: "v0.1.0-pre.3",
        releasedVersion: "0.1.0-pre.3",
      },
      text: "package.json is at 0.1.0-pre.4, not v0.1.0-pre.3's 0.1.0-pre.3, so a release is already prepared or the tag is missing.",
    },
    {
      refusal: { kind: "version-field-not-once", version: "0.1.0-pre.3" },
      text: 'package.json does not hold "version": "0.1.0-pre.3" exactly once',
    },
    {
      refusal: { kind: "section-present", version: "0.1.0-pre.4" },
      text: "CHANGELOG.md already has a section for 0.1.0-pre.4",
    },
    {
      refusal: { kind: "group-unfoldable", heading: "## 2.0.0-pre.1", group: "Notes" },
      text: "## 2.0.0-pre.1 has a group, Notes, that cannot be folded",
    },
    {
      refusal: { kind: "line-unfoldable", heading: "## 2.0.0-pre.1", line: "Prose." },
      text: '## 2.0.0-pre.1 has a line, "Prose.", that cannot be folded',
    },
    {
      refusal: {
        kind: "file-unwritten",
        path: "/repo/package.json",
        detail: "EACCES",
        restoration: { kind: "nothing-changed" },
      },
      text: "cannot write /repo/package.json: EACCES; nothing was changed",
    },
    {
      refusal: {
        kind: "file-unwritten",
        path: "/repo/package.json",
        detail: "EACCES",
        restoration: { kind: "restored" },
      },
      text: "cannot write /repo/package.json: EACCES; the files it had written are restored",
    },
    {
      refusal: {
        kind: "file-unwritten",
        path: "/repo/package.json",
        detail: "EACCES",
        restoration: { kind: "unrestored", paths: ["/repo/CHANGELOG.md", "/repo/package.json"] },
      },
      text: "cannot write /repo/package.json: EACCES; restore /repo/CHANGELOG.md and /repo/package.json by hand",
    },
  ])("words $refusal.kind with its data", ({ refusal, text }) => {
    const printed = mapReleasePullRequestRefusalToText({ refusal });

    expect(printed).toBe(text);
  });
});
