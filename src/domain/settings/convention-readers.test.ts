import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { areRepoPaths } from "../repository/repo-paths.ts";
import { mapConventionReadersToSettingsOutcome } from "./convention-readers.ts";
import { DEFAULT_CONVENTIONS } from "./conventions.ts";

describe("mapConventionReadersToSettingsOutcome", () => {
  it("notes each declared convention no check reads, leaving out the test files and the fixture folders, which the run reads", () => {
    const declared = [
      "generated",
      "layers",
      "testFiles",
      "fixtures",
      "casing",
      "vendored",
    ] as const;

    const casing = [{ folders: ["."], files: ["camelCase"] }] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: { ...DEFAULT_CONVENTIONS, casing }, declared },
      readers: [{ address: "loop-keyword#loops", conventions: [] }],
    });

    expect(notes).toEqual({
      outcome: "ok",
      value: [
        { kind: "declared-not-read", key: "generated" },
        { kind: "declared-not-read", key: "layers" },
        { kind: "declared-not-read", key: "casing" },
      ],
    });
  });

  it("notes a setting in its earlier form", () => {
    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: {
        conventions: DEFAULT_CONVENTIONS,
        declared: ["testFiles"],
        earlierForms: ["testFiles"],
      },
      readers: [],
    });

    expect(notes).toEqual({ outcome: "ok", value: [{ kind: "earlier-form", key: "testFiles" }] });
  });

  it("notes no convention a selected check reads", () => {
    const readers = [
      { address: "inner-layer-imports-outer#layer-order", conventions: ["layers"] },
    ] as const;

    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          layers: [{ name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] }],
        },
        declared: ["layers"],
      },
      readers,
    });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });

  it.each([
    {
      name: "identifiers",
      address: "name-off-its-casing#filename-case",
      notes: [{ kind: "casing-not-read", reach: "identifiers" }],
    },
    {
      name: "file names",
      address: "name-off-its-casing#naming-convention",
      notes: [{ kind: "casing-not-read", reach: "files" }],
    },
  ] as const)("notes once the casing of $name when only $address reads casing", (row) => {
    const casing = [
      { folders: ["."], identifiers: { type: ["PascalCase"] } },
      { folders: ["."], files: ["camelCase"], identifiers: { type: ["PascalCase"] } },
      { folders: ["."], files: ["camelCase"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: { ...DEFAULT_CONVENTIONS, casing }, declared: ["casing"] },
      readers: [{ address: row.address, conventions: ["generated", "casing"] }],
    });

    expect(notes).toEqual({ outcome: "ok", value: row.notes });
  });

  it("notes no casing when each part chosen has a check that reads it", () => {
    const casing = [
      { folders: ["."], files: ["camelCase"], identifiers: { type: ["PascalCase"] } },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: { ...DEFAULT_CONVENTIONS, casing }, declared: ["casing"] },
      readers: [
        { address: "name-off-its-casing#filename-case", conventions: ["casing"] },
        { address: "name-off-its-casing#naming-convention", conventions: ["casing"] },
      ],
    });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });

  it("refuses a check that reads layers when none are declared", () => {
    const readers = [
      { address: "loop-keyword#loops", conventions: [] },
      { address: "inner-layer-imports-outer#layer-order", conventions: ["layers"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      readers,
    });

    expect(notes).toEqual({
      outcome: "failed",
      error: {
        kind: "convention-undeclared",
        address: "inner-layer-imports-outer#layer-order",
        key: "layers",
      },
    });
  });

  it("refuses a check that reads vendored folders when none is declared", () => {
    const settled = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      readers: [
        { address: "edit-inside-vendored-code#vendored-changes", conventions: ["vendored"] },
      ],
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: {
        kind: "convention-undeclared",
        address: "edit-inside-vendored-code#vendored-changes",
        key: "vendored",
      },
    });
  });

  it("accepts a check that reads vendored folders when one is declared", () => {
    const paths = { sdk: "vendor/sdk" };
    assert(areRepoPaths(paths));
    const vendored = [{ folder: paths.sdk, outsideParty: "acme", version: "2.1.0" }];

    const settled = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: { ...DEFAULT_CONVENTIONS, vendored }, declared: ["vendored"] },
      readers: [
        { address: "edit-inside-vendored-code#vendored-changes", conventions: ["vendored"] },
      ],
    });

    expect(settled).toEqual({ outcome: "ok", value: [] });
  });

  it.each([
    { name: "the folder itself", excluded: "vendor/sdk" },
    { name: "a folder above it", excluded: "vendor" },
  ])(
    "refuses a check that reads vendored folders when exclude lists $name, naming both entries",
    ({ excluded }) => {
      const paths = { maps: "libs/maps", sdk: "vendor/sdk", excluded, dist: "dist" };
      assert(areRepoPaths(paths));
      const vendored = [
        { folder: paths.maps, outsideParty: "acme", version: "4" },
        { folder: paths.sdk, outsideParty: "acme", version: "2.1.0" },
      ];

      const settled = mapConventionReadersToSettingsOutcome({
        excluded: [paths.dist, paths.excluded],
        reading: { conventions: { ...DEFAULT_CONVENTIONS, vendored }, declared: ["vendored"] },
        readers: [
          { address: "edit-inside-vendored-code#vendored-changes", conventions: ["vendored"] },
        ],
      });

      expect(settled).toEqual({
        outcome: "failed",
        error: {
          kind: "vendored-folder-excluded",
          address: "edit-inside-vendored-code#vendored-changes",
          folder: "vendor/sdk",
          exclude: excluded,
        },
      });
    },
  );

  it("takes an excluded vendored folder when no selected check reads vendored folders", () => {
    const paths = { sdk: "vendor/sdk" };
    assert(areRepoPaths(paths));
    const vendored = [{ folder: paths.sdk, outsideParty: "acme", version: "2.1.0" }];

    const settled = mapConventionReadersToSettingsOutcome({
      excluded: [paths.sdk],
      reading: { conventions: { ...DEFAULT_CONVENTIONS, vendored }, declared: ["vendored"] },
      readers: [{ address: "loop-keyword#loops", conventions: [] }],
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: [],
    });
  });

  it.each([
    { name: "none are declared", declared: [], fixtures: [] },
    { name: "an empty list is declared", declared: ["fixtures"], fixtures: [] },
    {
      name: "no entry names a folder",
      declared: ["fixtures"],
      fixtures: [{ folders: ["."], names: [] }],
    },
  ] as const)("refuses a check that reads fixtures when $name", ({ declared, fixtures }) => {
    const readers = [
      { address: "fixture-outside-a-test#fixture-imports", conventions: ["fixtures"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: { ...DEFAULT_CONVENTIONS, fixtures }, declared },
      readers,
    });

    expect(notes).toEqual({
      outcome: "failed",
      error: {
        kind: "convention-undeclared",
        address: "fixture-outside-a-test#fixture-imports",
        key: "fixtures",
      },
    });
  });

  it("accepts a check that reads fixtures when only a later entry names a folder", () => {
    const fixtures = [
      { folders: ["."], names: [] },
      { folders: ["."], names: ["testdata"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: { ...DEFAULT_CONVENTIONS, fixtures }, declared: ["fixtures"] },
      readers: [{ address: "fixture-outside-a-test#fixture-imports", conventions: ["fixtures"] }],
    });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });

  it("accepts a check that reads fixtures when a folder is declared", () => {
    const readers = [
      { address: "fixture-outside-a-test#fixture-imports", conventions: ["fixtures"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          fixtures: [{ folders: ["."], names: ["testdata"] }],
        },
        declared: ["fixtures"],
      },
      readers,
    });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });

  it("does not refuse a check that reads the generated files or the test files when neither is declared", () => {
    const readers = [
      { address: "shorthand-name#identifier-names", conventions: ["generated", "testFiles"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      excluded: [],
      reading: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      readers,
    });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });
});
