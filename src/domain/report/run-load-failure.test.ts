import { assert, describe, expect, it } from "vitest";

import { createCommit } from "../repository/commit.ts";
import { repoPathOf } from "../repository/repo-path-of.ts";
import {
  createRunLoadFailure,
  type RunLoadFailure,
  type RunLoadFailureSource,
} from "./run-load-failure.ts";

type TaggedRow = {
  readonly name: string;
  readonly source: RunLoadFailureSource;
  readonly failure: RunLoadFailure;
};

describe("createRunLoadFailure, a base the change refuses", () => {
  it("tags a landing commit outside HEAD's history as the change's", () => {
    const revision = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(revision.outcome === "ok");

    const tagged = createRunLoadFailure({
      source: { kind: "landing-outside-history", revision: revision.value },
    });

    expect(tagged).toEqual({
      context: "change",
      failure: {
        kind: "landing-outside-history",
        revision: "1234567890abcdef1234567890abcdef12345678",
      },
    });
  });

  it("tags a revision with no merge base with HEAD as the change's", () => {
    const tagged = createRunLoadFailure({
      source: { kind: "revision-without-merge-base", revision: "origin/main" },
    });

    expect(tagged).toEqual({
      context: "change",
      failure: { kind: "revision-without-merge-base", revision: "origin/main" },
    });
  });

  it("tags a run given no base as the change's", () => {
    const tagged = createRunLoadFailure({ source: { kind: "base-required" } });

    expect(tagged).toEqual({ context: "change", failure: { kind: "base-required" } });
  });
});

describe("createRunLoadFailure, a failure no context owns yet", () => {
  it.each<TaggedRow>([
    {
      name: "arguments-invalid",
      source: { kind: "arguments-invalid", detail: "--repo needs a value" },
      failure: {
        context: "shared",
        failure: { kind: "arguments-invalid", detail: "--repo needs a value" },
      },
    },
    {
      name: "file-unreadable",
      source: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
      failure: {
        context: "shared",
        failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
      },
    },
    {
      name: "rule-sets-share-a-check",
      source: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#loops",
        ruleSets: ["hone", "acme"],
      },
      failure: {
        context: "shared",
        failure: {
          kind: "rule-sets-share-a-check",
          check: "loop-keyword#loops",
          ruleSets: ["hone", "acme"],
        },
      },
    },
    {
      name: "mechanism-not-allowed",
      source: { kind: "mechanism-not-allowed", address: "loop-keyword#loops", mechanism: "walker" },
      failure: {
        context: "shared",
        failure: {
          kind: "mechanism-not-allowed",
          address: "loop-keyword#loops",
          mechanism: "walker",
        },
      },
    },
    {
      name: "piece-missing",
      source: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      failure: {
        context: "shared",
        failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      },
    },
    {
      name: "git-failed",
      source: { kind: "git-failed", detail: "not a git repository" },
      failure: {
        context: "shared",
        failure: { kind: "git-failed", detail: "not a git repository" },
      },
    },
    {
      name: "config-root-untracked",
      source: { kind: "config-root-untracked", root: repoPathOf("packages/gone") },
      failure: {
        context: "shared",
        failure: { kind: "config-root-untracked", root: repoPathOf("packages/gone") },
      },
    },
    {
      name: "catalogue-not-read",
      source: {
        kind: "catalogue-not-read",
        path: "rules/typescript/symptoms.json",
        reason: { reason: "absent" },
      },
      failure: {
        context: "shared",
        failure: {
          kind: "catalogue-not-read",
          path: "rules/typescript/symptoms.json",
          reason: { reason: "absent" },
        },
      },
    },
    {
      name: "upgrade-needed",
      source: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      failure: {
        context: "shared",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
    },
    {
      name: "symptom-unheld",
      source: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
      failure: {
        context: "shared",
        failure: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
      },
    },
  ])("tags $name as shared", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, a check choice the settings refuse", () => {
  it.each<TaggedRow>([
    {
      name: "an unknown check",
      source: { kind: "unknown-check", address: "claimed-type#casts" },
      failure: {
        context: "settings",
        failure: { kind: "unknown-check", address: "claimed-type#casts" },
      },
    },
    {
      name: "an engine the check does not run on",
      source: {
        kind: "engine-not-allowed",
        address: "date-used-directly#clock-sources",
        engine: "eslint",
        engines: ["walker"],
      },
      failure: {
        context: "settings",
        failure: {
          kind: "engine-not-allowed",
          address: "date-used-directly#clock-sources",
          engine: "eslint",
          engines: ["walker"],
        },
      },
    },
    {
      name: "checks given different settings",
      source: {
        kind: "check-settings-differ",
        address: "branch-in-a-test#loops",
        other: "branch-in-a-test#conditionals",
      },
      failure: {
        context: "settings",
        failure: {
          kind: "check-settings-differ",
          address: "branch-in-a-test#loops",
          other: "branch-in-a-test#conditionals",
        },
      },
    },
  ])("tags $name as the settings'", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, records that could not be read", () => {
  it.each<TaggedRow>([
    {
      name: "git failing to read the records at the base",
      source: {
        kind: "records-folder",
        failure: { kind: "git-failed", command: "git ls-tree", detail: "bad object origin/main" },
      },
      failure: {
        context: "records",
        failure: {
          kind: "records-folder",
          failure: { kind: "git-failed", command: "git ls-tree", detail: "bad object origin/main" },
        },
      },
    },
    {
      name: "refused records documents",
      source: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: repoPathOf("hone-records/notes.md") }],
      },
      failure: {
        context: "records",
        failure: {
          kind: "records-documents",
          refusals: [{ kind: "not-a-records-file", file: repoPathOf("hone-records/notes.md") }],
        },
      },
    },
  ])("tags $name as the records'", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});

describe("createRunLoadFailure, a failure named by the version 1 settings path", () => {
  it.each<TaggedRow>([
    {
      name: "the absent settings file",
      source: { kind: "selection-absent", repo: "/work/shop" },
      failure: { context: "shared", failure: { kind: "config-absent", repo: "/work/shop" } },
    },
    {
      name: "a runner that failed",
      source: {
        kind: "runner-failed",
        mechanism: "eslint",
        failure: { kind: "tool-failed", detail: "ESLint stopped" },
      },
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failure: { kind: "tool-failed", detail: "ESLint stopped" },
        },
      },
    },
  ])("hands $name to the version 1 naming", ({ source, failure }) => {
    const tagged = createRunLoadFailure({ source });

    expect(tagged).toEqual(failure);
  });
});
