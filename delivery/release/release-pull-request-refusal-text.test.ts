import { describe, expect, it } from "vitest";

import { CHANGELOG_FILE } from "./changelog.ts";
import { MANIFEST_FILE } from "./release-files.ts";
import { mapReleasePullRequestRefusalToText } from "./release-pull-request-refusal-text.ts";
import type { ReleasePullRequestRefusal } from "./release-pull-request.ts";

describe("mapReleasePullRequestRefusalToText", () => {
  it.each<{ readonly refusal: ReleasePullRequestRefusal; readonly pattern: RegExp }>([
    {
      refusal: { kind: "script-unlocated", url: "file:///repo/x.ts", detail: "no such module" },
      pattern: /\bno such module$/u,
    },
    {
      refusal: {
        kind: "root-unresolved",
        failure: { kind: "working-directory-unusable", path: "/unusable/root" },
      },
      pattern: /\/unusable\/root$/u,
    },
    {
      refusal: { kind: "file-unread", path: "/repo/CHANGELOG.md", detail: "ENOENT" },
      pattern: /\/repo\/CHANGELOG\.md\b.*\bENOENT$/u,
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
      pattern: /^git log\b.*\bfatal: bad revision$/u,
    },
    {
      refusal: { kind: "history-merged", tag: "v0.1.0-pre.3", merges: ["Merge one"] },
      pattern: /\bv0\.1\.0-pre\.3\b.*"Merge one"/u,
    },
    {
      refusal: { kind: "history-merged", tag: "v0.1.0-pre.3", merges: ["Merge one", "Merge two"] },
      pattern: /\bv0\.1\.0-pre\.3\b.*\b2\b.*"Merge one", "Merge two"/u,
    },
    {
      refusal: { kind: "history-merged", tag: "v0.1.0-pre.3", merges: ["Merge\u202Eone"] },
      pattern: /"Merge\\u202eone"/u,
    },
    {
      refusal: { kind: "release-tag-missing" },
      pattern: /\S/u,
    },
    {
      refusal: { kind: "line-unchanged", tag: "v1.0.0" },
      pattern: /\bv1\.0\.0\b/u,
    },
    {
      refusal: { kind: "channel-unchanged", tag: "v0.1.0-pre.3", channel: "pre-release" },
      pattern: /\bv0\.1\.0-pre\.3\b.*\bpre-release\b/u,
    },
    {
      refusal: {
        kind: "manifest-version-unread",
        failure: { kind: "manifest-invalid", detail: "version: Required" },
      },
      pattern: /\bversion: Required$/u,
    },
    {
      refusal: {
        kind: "manifest-version-moved",
        manifestVersion: "0.1.0-pre.4",
        tag: "v0.1.0-pre.3",
        releasedVersion: "0.1.0-pre.3",
      },
      pattern: /\b0\.1\.0-pre\.4\b.*\bv0\.1\.0-pre\.3\b.*\s0\.1\.0-pre\.3\b/u,
    },
    {
      refusal: { kind: "version-field-not-once", version: "0.1.0-pre.3" },
      pattern: /"version": "0\.1\.0-pre\.3"/u,
    },
    {
      refusal: { kind: "section-present", version: "0.1.0-pre.4" },
      pattern: /\b0\.1\.0-pre\.4$/u,
    },
    {
      refusal: { kind: "group-unfoldable", heading: "## 2.0.0-pre.1", group: "Notes" },
      pattern: /^## 2\.0\.0-pre\.1\b.*\bNotes\b/u,
    },
    {
      refusal: { kind: "line-unfoldable", heading: "## 2.0.0-pre.1", line: "Prose." },
      pattern: /^## 2\.0\.0-pre\.1\b.*"Prose\."/u,
    },
    {
      refusal: { kind: "line-unfoldable", heading: "## 2.0.0-pre.1", line: "Pro\u202Ese." },
      pattern: /"Pro\\u202ese\."/u,
    },
    {
      refusal: {
        kind: "file-unwritten",
        path: "/repo/package.json",
        detail: "EACCES",
        restoration: { kind: "nothing-changed" },
      },
      pattern: /\/repo\/package\.json\b.*\bEACCES\b/u,
    },
    {
      refusal: {
        kind: "file-unwritten",
        path: "/repo/package.json",
        detail: "EACCES",
        restoration: { kind: "restored" },
      },
      pattern: /\/repo\/package\.json\b.*\bEACCES\b/u,
    },
    {
      refusal: {
        kind: "file-unwritten",
        path: "/repo/package.json",
        detail: "EACCES",
        restoration: { kind: "unrestored", paths: ["/repo/CHANGELOG.md", "/repo/package.json"] },
      },
      pattern:
        /\/repo\/package\.json\b.*\bEACCES\b.*\/repo\/CHANGELOG\.md\b.*\/repo\/package\.json\b/u,
    },
  ])("puts $refusal.kind's data in its line", ({ refusal, pattern }) => {
    const printed = mapReleasePullRequestRefusalToText({ refusal });

    expect(printed).toMatch(pattern);
  });

  it.each<{ readonly refusal: ReleasePullRequestRefusal }>([
    {
      refusal: {
        kind: "manifest-version-unread",
        failure: { kind: "manifest-invalid", detail: "x" },
      },
    },
    {
      refusal: {
        kind: "manifest-version-moved",
        manifestVersion: "0.1.0-pre.4",
        tag: "v0.1.0-pre.3",
        releasedVersion: "0.1.0-pre.3",
      },
    },
    { refusal: { kind: "version-field-not-once", version: "0.1.0-pre.3" } },
  ])("names the manifest $refusal.kind is about by its owner's name", ({ refusal }) => {
    const printed = mapReleasePullRequestRefusalToText({ refusal });

    expect(printed).toContain(MANIFEST_FILE);
  });

  it("names the changelog a section is already in by its owner's name", () => {
    const refusal = { kind: "section-present", version: "0.1.0-pre.4" } as const;

    const printed = mapReleasePullRequestRefusalToText({ refusal });

    expect(printed).toContain(CHANGELOG_FILE);
  });

  it("words a write that changed nothing apart from one that restored what it wrote", () => {
    const failure = {
      kind: "file-unwritten",
      path: "/repo/package.json",
      detail: "EACCES",
    } as const;

    const nothingChanged = mapReleasePullRequestRefusalToText({
      refusal: { ...failure, restoration: { kind: "nothing-changed" } },
    });
    const restored = mapReleasePullRequestRefusalToText({
      refusal: { ...failure, restoration: { kind: "restored" } },
    });

    expect(nothingChanged).not.toBe(restored);
  });
});
