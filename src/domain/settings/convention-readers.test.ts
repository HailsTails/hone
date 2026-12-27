import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { mapConventionReadersToSettingsOutcome } from "./convention-readers.ts";
import { DEFAULT_CONVENTIONS } from "./conventions.ts";

describe("mapConventionReadersToSettingsOutcome", () => {
  it("notes each declared convention no check reads, leaving out the test files and the fixture folders, which the run reads", () => {
    const declared = ["generated", "layers", "testFiles", "fixtures", "casing"] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      reading: { conventions: DEFAULT_CONVENTIONS, declared },
      readers: [],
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

  it("notes no convention a selected check reads", () => {
    const readers = [
      { address: "inner-layer-imports-outer#layer-order", conventions: ["layers"] },
    ] as const;

    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");

    const notes = mapConventionReadersToSettingsOutcome({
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

  it("refuses a check that reads layers when none are declared", () => {
    const readers = [
      { address: "loop-keyword#loops", conventions: [] },
      { address: "inner-layer-imports-outer#layer-order", conventions: ["layers"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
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

  it.each([
    { name: "none are declared", declared: [] },
    { name: "an empty list is declared", declared: ["fixtures"] },
  ] as const)("refuses a check that reads fixtures when $name", ({ declared }) => {
    const readers = [
      { address: "fixture-outside-a-test#fixture-imports", conventions: ["fixtures"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      reading: { conventions: { ...DEFAULT_CONVENTIONS, fixtures: [] }, declared },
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

  it("accepts a check that reads fixtures when a folder is declared", () => {
    const readers = [
      { address: "fixture-outside-a-test#fixture-imports", conventions: ["fixtures"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({
      reading: {
        conventions: { ...DEFAULT_CONVENTIONS, fixtures: ["testdata"] },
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
      reading: { conventions: DEFAULT_CONVENTIONS, declared: [] },
      readers,
    });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });
});
