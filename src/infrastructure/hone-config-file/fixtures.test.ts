import { assert, describe, expect, it } from "vitest";

import { mapDocumentToConventions } from "./conventions.ts";

describe("fixtures in the settings file", () => {
  it.each([
    {
      name: "a list of entries",
      fixtures: [
        { folders: [".", "server"], names: ["samples"] },
        { folders: ["web"], names: [] },
      ],
      read: [
        { folders: [".", "server"], names: ["samples"] },
        { folders: ["web"], names: [] },
      ],
    },
    {
      name: "an entry that leaves its names out as naming none",
      fixtures: [{ folders: ["web"] }],
      read: [{ folders: ["web"], names: [] }],
    },
    {
      name: "the earlier list of names as the repository root's entry",
      fixtures: ["samples", "cases"],
      read: [{ folders: ["."], names: ["samples", "cases"] }],
    },
    { name: "an empty list as no entry", fixtures: [], read: [] },
  ])("reads $name", ({ fixtures, read: expected }) => {
    const read = mapDocumentToConventions({ document: { fixtures } });

    assert(read.outcome === "ok");
    expect(read.value.conventions.fixtures).toEqual(expected);
  });

  it.each([
    {
      name: "an entry with no folder",
      fixtures: [{ folders: [], names: ["samples"] }],
      faults: [
        {
          kind: "field-refused",
          path: ["fixtures", 0, "folders"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
      ],
    },
    {
      name: "a folder written as a glob",
      fixtures: [{ folders: ["packages/*"], names: ["samples"] }],
      faults: [
        {
          kind: "field-refused",
          path: ["fixtures", 0, "folders", 0],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    },
    {
      name: "a fixture folder written as a path",
      fixtures: [{ folders: ["web"], names: ["test/samples"] }],
      faults: [
        {
          kind: "field-refused",
          path: ["fixtures", 0, "names", 0],
          refusal: { kind: "text-misformed", form: "folder-name" },
        },
      ],
    },
    {
      name: "a key an entry doesn't take",
      fixtures: [{ folders: ["web"], name: ["samples"] }],
      faults: [
        {
          kind: "field-refused",
          path: ["fixtures", 0, "name"],
          refusal: { kind: "key-not-allowed" },
        },
      ],
    },
    {
      name: "one folder in two entries",
      fixtures: [{ folders: ["web"], names: ["samples"] }, { folders: ["server", "web"] }],
      faults: [{ kind: "fixtures-folder-listed-twice", folder: "web" }],
    },
  ])("refuses $name", ({ fixtures, faults }) => {
    const read = mapDocumentToConventions({ document: { fixtures } });

    expect(read).toEqual({ outcome: "failed", error: { kind: "malformed", faults } });
  });
});
