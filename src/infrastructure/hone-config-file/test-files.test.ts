import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { DEFAULT_TEST_FILES } from "../../domain/settings/test-files.ts";
import { mapDocumentToConventions } from "./conventions.ts";
import { mapTestFilesToWire } from "./test-files.ts";

describe("testFiles as a list of folder entries", () => {
  it("reads the entry of the repository root as every file's names, and each other folder's as its own", () => {
    const testFiles = [
      { folders: ["."], suffixes: ["it"], testFolders: ["suites"], integrationSuffixes: ["slow"] },
      {
        folders: ["web", "packages/ui"],
        suffixes: ["check"],
        testFolders: ["__tests__"],
        integrationSuffixes: ["e2e"],
      },
    ];

    const read = mapDocumentToConventions({ document: { testFiles } });

    const ofWeb = { suffixes: ["check"], folders: ["__tests__"], integrationSuffixes: ["e2e"] };
    expect(read).toEqual({
      outcome: "ok",
      value: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          testFiles: {
            suffixes: ["it"],
            folders: ["suites"],
            integrationSuffixes: ["slow"],
            inFolders: [
              { within: "web", ...ofWeb },
              { within: "packages/ui", ...ofWeb },
            ],
          },
        },
        declared: ["testFiles"],
      },
    });
  });

  it("gives a value an entry leaves out Hone's default, not the outer entry's", () => {
    const testFiles = [
      { folders: ["."], suffixes: ["it"], testFolders: ["suites"], integrationSuffixes: ["slow"] },
      { folders: ["web"] },
    ];

    const read = mapDocumentToConventions({ document: { testFiles } });

    assert(read.outcome === "ok");
    const { inFolders } = read.value.conventions.testFiles;
    expect(inFolders).toEqual([{ within: "web", ...DEFAULT_TEST_FILES }]);
  });

  it("gives the files outside every entry Hone's default", () => {
    const testFiles = [{ folders: ["web"], suffixes: ["check"] }];

    const read = mapDocumentToConventions({ document: { testFiles } });

    assert(read.outcome === "ok");
    const { testFiles: names } = read.value.conventions;
    expect(names).toEqual({
      ...DEFAULT_TEST_FILES,
      inFolders: [
        { within: "web", suffixes: ["check"], folders: [], integrationSuffixes: ["integration"] },
      ],
    });
  });

  it.each([
    {
      name: "a list with no entry",
      testFiles: [],
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
      ],
    },
    {
      name: "an entry with no folder",
      testFiles: [{ folders: [] }],
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles", 0, "folders"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
      ],
    },
    {
      name: "a folder written as a glob",
      testFiles: [{ folders: ["packages/*"] }],
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles", 0, "folders", 0],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    },
    {
      name: "a test folder written as a path",
      testFiles: [{ folders: ["web"], testFolders: ["src/__tests__"] }],
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles", 0, "testFolders", 0],
          refusal: { kind: "text-misformed", form: "folder-name" },
        },
      ],
    },
    {
      name: "one folder in two entries",
      testFiles: [{ folders: ["web"] }, { folders: ["server", "web"] }],
      faults: [{ kind: "test-files-folder-listed-twice", folder: "web" }],
    },
    {
      name: "a suffix in two roles in one entry",
      testFiles: [
        { folders: ["."], suffixes: ["it"] },
        { folders: ["web"], suffixes: ["integration"], integrationSuffixes: ["integration"] },
      ],
      faults: [{ kind: "suffix-in-two-roles", suffix: "integration" }],
    },
    {
      name: "a suffix in the default integration role",
      testFiles: [{ folders: ["web"], suffixes: ["integration"] }],
      faults: [{ kind: "suffix-in-two-roles", suffix: "integration" }],
    },
    {
      name: "neither a list nor the earlier object",
      testFiles: "test",
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles"],
          refusal: { kind: "wrong-type", type: "array" },
        },
      ],
    },
  ])("refuses $name", ({ testFiles, faults }) => {
    const read = mapDocumentToConventions({ document: { testFiles } });

    expect(read).toEqual({ outcome: "failed", error: { kind: "malformed", faults } });
  });

  it("refuses a fixture folder that only a later entry names a test folder", () => {
    const testFiles = [
      { folders: ["web"], testFolders: ["suites"] },
      { folders: ["server"], testFolders: ["held"] },
    ];

    const read = mapDocumentToConventions({ document: { testFiles, fixtures: ["held"] } });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "malformed", faults: [{ kind: "folder-in-two-roles", folder: "held" }] },
    });
  });
});

describe("mapTestFilesToWire", () => {
  it("writes an entry for the repository root, then one for each folder with its own names", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const wire = mapTestFilesToWire({
      suffixes: ["it"],
      folders: ["suites"],
      integrationSuffixes: ["slow"],
      inFolders: [
        { within: paths.web, suffixes: ["check"], folders: ["held"], integrationSuffixes: ["e2e"] },
      ],
    });

    expect(wire).toEqual([
      { folders: ["."], suffixes: ["it"], testFolders: ["suites"], integrationSuffixes: ["slow"] },
      {
        folders: ["web"],
        suffixes: ["check"],
        testFolders: ["held"],
        integrationSuffixes: ["e2e"],
      },
    ]);
  });
});
