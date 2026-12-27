import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import {
  createReferenceReader,
  mapTextToLeadingReferences,
  mapTextToReferences,
  readLocatedChecks,
} from "./located-references.ts";

const BINDING = {
  address: "untracked-escape#directive-pointers",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/repo/pieces/directive-pointers",
  settings: { module: "comments-directives.ts" },
} satisfies Omit<CheckBinding, "edition" | "settingValues">;

describe("readLocatedChecks", () => {
  it("reads each binding with the tracker patterns it was given", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const trackers = [
      { place: "repository", pattern: /^\(spec-(\d+)\)$/, path: "specs/$1.md" },
    ] as const;
    const binding: CheckBinding = {
      ...BINDING,
      edition: edition.value,
      settingValues: { trackerPatterns: { kind: "located-pattern-list", value: trackers } },
    };

    const checks = readLocatedChecks({ bindings: [binding] });

    expect(checks).toEqual({ outcome: "ok", value: [{ binding, trackers }] });
  });

  it("refuses a binding whose trackerPatterns is of another kind", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding: CheckBinding = {
      ...BINDING,
      edition: edition.value,
      settingValues: { trackerPatterns: { kind: "pattern-list", value: [/^\(\d+\)$/] } },
    };

    const checks = readLocatedChecks({ bindings: [binding] });

    expect(checks).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot: "/repo/pieces/directive-pointers",
        check: "untracked-escape#directive-pointers",
        settingKind: "located-pattern-list",
        setting: "trackerPatterns",
      },
    });
  });
});

describe("mapTextToReferences", () => {
  it.each([
    { text: "see (OPS-18) and (spec-7)", references: ["(OPS-18)", "(spec-7)"] },
    { text: "see (legacy)", references: [] },
    { text: "see (https://example.test/issues)", references: [] },
    { text: "see (issue 42)", references: [] },
  ])("finds the numbered references of $text", ({ text, references }) => {
    const found = mapTextToReferences({ text });

    expect(found).toEqual(references);
  });
});

describe("mapTextToLeadingReferences", () => {
  it.each([
    { text: " (OPS-18) follow-up (spec-7)", references: ["(OPS-18)"] },
    { text: "follow-up (OPS-18)", references: [] },
    { text: "(legacy) (OPS-18)", references: [] },
  ])("finds the reference that opens $text", ({ text, references }) => {
    const found = mapTextToLeadingReferences({ text });

    expect(found).toEqual(references);
  });
});

describe("createReferenceReader", () => {
  it.each([
    { reference: "(OPS-18)", standing: { kind: "tracked" } },
    { reference: "(ABC-18)", standing: { kind: "untracked" } },
  ])("reads $reference by its shape alone under a tracker outside the repository", (row) => {
    const readStanding = createReferenceReader({
      repository: { files: [], readPresence: () => "absent" },
      uncheckedFiles: [],
    });

    const standing = readStanding({
      references: [row.reference],
      trackers: [
        { place: "outside", pattern: /^\(OPS-\d+\)$/ },
        { place: "outside", pattern: /^\(LEG-\d+\)$/ },
      ],
    });

    expect(standing).toEqual(row.standing);
  });

  it.each([
    {
      name: "a file at the path the reference fills in",
      pattern: /^\(spec-(\d+)\)$/,
      path: "specs/$1.md",
      reference: "(spec-7)",
    },
    {
      name: "a file whose name goes on past the number",
      pattern: /^\(ADR-(\d+)\)$/,
      path: "docs/adr/$1-*.md",
      reference: "(ADR-0012)",
    },
    {
      name: "a file anywhere in a folder",
      pattern: /^\(intent-(\d+)\)$/,
      path: "intents/$1/**",
      reference: "(intent-3)",
    },
    {
      name: "a named group of the pattern",
      pattern: /^\(spec-(?<id>\d+)\)$/,
      path: "specs/$<id>.md",
      reference: "(spec-7)",
    },
    {
      name: "a pattern that matches only part of the reference",
      pattern: /spec-(\d+)/,
      path: "specs/$1.md",
      reference: "(spec-7)",
    },
    {
      name: "a reference with a wildcard character outside the part the path takes",
      pattern: /blob\/main\/([^?)]+)/,
      path: "$1",
      reference: "(https://github.com/acme/app/blob/main/specs/7.md?plain=1)",
    },
  ])("resolves $name", ({ pattern, path, reference }) => {
    const files = { spec: "specs/7.md", adr: "docs/adr/0012-queue.md", intent: "intents/3/a/b.md" };
    assert(areRepoPaths(files));
    const readStanding = createReferenceReader({
      repository: { files: [files.spec, files.adr, files.intent], readPresence: () => "absent" },
      uncheckedFiles: [],
    });

    const standing = readStanding({
      references: [reference],
      trackers: [{ place: "repository", pattern, path }],
    });

    expect(standing).toEqual({ kind: "tracked" });
  });

  it.each([
    { name: "no tracked file has", reference: "(spec-8)", path: "specs/8.md" },
    { name: "only a deleted unchecked file has", reference: "(spec-10)", path: "specs/10.md" },
    {
      name: "a wildcard in the reference would match",
      reference: "(spec-*7)",
      path: "specs/*7.md",
    },
    { name: "is a folder", reference: "(spec-archive)", path: "specs/archive.md" },
    { name: "leaves the repository", reference: "(spec-../7)", path: "specs/../7.md" },
  ])("names the path $name as missing", ({ reference, path }) => {
    const files = { deleted: "specs/10.md", spec: "specs/7.md", archived: "specs/archive.md/7.md" };
    assert(areRepoPaths(files));
    const readStanding = createReferenceReader({
      repository: { files: [files.spec, files.archived], readPresence: () => "absent" },
      uncheckedFiles: [files.deleted],
    });

    const standing = readStanding({
      references: [reference],
      trackers: [{ place: "repository", pattern: /^\(spec-(\S+)\)$/, path: "specs/$1.md" }],
    });

    expect(standing).toEqual({ kind: "missing", path });
  });

  it("holds a reference to its repository path though a looser outside pattern also matches", () => {
    const readStanding = createReferenceReader({
      repository: { files: [], readPresence: () => "absent" },
      uncheckedFiles: [],
    });

    const standing = readStanding({
      references: ["(spec-8)"],
      trackers: [
        { place: "outside", pattern: /^\(\S+\)$/ },
        { place: "repository", pattern: /^\(spec-(\d+)\)$/, path: "specs/$1.md" },
      ],
    });

    expect(standing).toEqual({ kind: "missing", path: "specs/8.md" });
  });

  it("resolves a reference that any one of several repository paths holds", () => {
    const files = { archived: "archive/8.md" };
    assert(areRepoPaths(files));
    const readStanding = createReferenceReader({
      repository: { files: [files.archived], readPresence: () => "absent" },
      uncheckedFiles: [],
    });

    const standing = readStanding({
      references: ["(spec-8)"],
      trackers: [
        { place: "repository", pattern: /^\(spec-(\d+)\)$/, path: "specs/$1.md" },
        { place: "repository", pattern: /^\(spec-(\d+)\)$/, path: "archive/$1.md" },
      ],
    });

    expect(standing).toEqual({ kind: "tracked" });
  });

  it.each([
    { references: ["(spec-8)", "(spec-7)"], standing: { kind: "tracked" } },
    { references: ["(ABC-1)", "(spec-8)"], standing: { kind: "missing", path: "specs/8.md" } },
    { references: [], standing: { kind: "untracked" } },
  ])("reads $references together as $standing.kind", ({ references, standing }) => {
    const files = { spec: "specs/7.md" };
    assert(areRepoPaths(files));
    const readStanding = createReferenceReader({
      repository: { files: [files.spec], readPresence: () => "absent" },
      uncheckedFiles: [],
    });

    const read = readStanding({
      references,
      trackers: [{ place: "repository", pattern: /^\(spec-(\d+)\)$/, path: "specs/$1.md" }],
    });

    expect(read).toEqual(standing);
  });
});
