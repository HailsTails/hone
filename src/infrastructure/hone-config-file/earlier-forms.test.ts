import { assert, describe, expect, it } from "vitest";

import { findEarlierForms, mapEarlierFormsToDocument } from "./earlier-forms.ts";
import { mapDocumentToSettingsFile } from "./settings-file.ts";

describe("findEarlierForms", () => {
  it("names testFiles declared as one object", () => {
    const forms = findEarlierForms({
      document: { testFiles: { suffixes: ["spec"], folders: [] } },
    });

    expect(forms).toEqual(["testFiles"]);
  });

  it("names testFiles and fixtures when both are in their earlier form", () => {
    const forms = findEarlierForms({
      document: { fixtures: ["samples"], testFiles: { suffixes: ["spec"], folders: [] } },
    });

    expect(forms).toEqual(["testFiles", "fixtures"]);
  });

  it.each([
    { name: "a list of test files entries", document: { testFiles: [{ folders: ["."] }] } },
    { name: "a list of fixtures entries", document: { fixtures: [{ folders: ["web"] }] } },
    { name: "an empty list of fixtures", document: { fixtures: [] } },
    { name: "neither setting", document: { version: 2 } },
    { name: "a document that is not an object", document: "text" },
  ])("names nothing for $name", ({ document }) => {
    const forms = findEarlierForms({ document });

    expect(forms).toEqual([]);
  });
});

describe("mapEarlierFormsToDocument", () => {
  it("writes the test files object as the repository root's entry, beside the other settings", () => {
    const document = {
      version: 2,
      testFiles: { suffixes: ["spec"], folders: ["suites"], integrationSuffixes: ["wide"] },
      forfeiture: "elsewhere",
    };

    const rewrite = mapEarlierFormsToDocument({ document });

    expect(rewrite).toEqual({
      document: {
        version: 2,
        testFiles: [
          {
            folders: ["."],
            suffixes: ["spec"],
            testFolders: ["suites"],
            integrationSuffixes: ["wide"],
          },
        ],
        forfeiture: "elsewhere",
      },
      rewritten: ["testFiles"],
    });
  });

  it("leaves out the integration suffixes when the default stays the same", () => {
    const document = { testFiles: { suffixes: ["spec"], folders: [] } };

    const rewrite = mapEarlierFormsToDocument({ document });

    expect(rewrite).toEqual({
      document: { testFiles: [{ folders: ["."], suffixes: ["spec"], testFolders: [] }] },
      rewritten: ["testFiles"],
    });
  });

  it("keeps omitted integration suffixes filtered when the earlier form used one as a test suffix", () => {
    const document = {
      version: 2,
      ruleSets: {},
      checks: {},
      testFiles: { suffixes: ["integration"], folders: [] },
    };

    const before = mapDocumentToSettingsFile({ document });
    const rewrite = mapEarlierFormsToDocument({ document });
    const reopened = mapDocumentToSettingsFile({ document: rewrite.document });

    expect(rewrite).toEqual({
      document: {
        version: 2,
        ruleSets: {},
        checks: {},
        testFiles: [
          { folders: ["."], suffixes: ["integration"], testFolders: [], integrationSuffixes: [] },
        ],
      },
      rewritten: ["testFiles"],
    });
    assert(before.outcome === "ok");
    assert(reopened.outcome === "ok");
    expect(reopened.value.conventions.conventions.testFiles).toEqual(
      before.value.conventions.conventions.testFiles,
    );
  });

  it("writes the list of fixture names as the repository root's entry", () => {
    const document = { fixtures: ["samples", "cases"], forfeiture: "elsewhere" };

    const rewrite = mapEarlierFormsToDocument({ document });

    expect(rewrite).toEqual({
      document: {
        fixtures: [{ folders: ["."], names: ["samples", "cases"] }],
        forfeiture: "elsewhere",
      },
      rewritten: ["fixtures"],
    });
  });

  it("writes both settings when both are in their earlier form", () => {
    const document = { testFiles: { suffixes: ["spec"] }, fixtures: ["samples"] };

    const rewrite = mapEarlierFormsToDocument({ document });

    expect(rewrite).toEqual({
      document: {
        testFiles: [{ folders: ["."], suffixes: ["spec"] }],
        fixtures: [{ folders: ["."], names: ["samples"] }],
      },
      rewritten: ["testFiles", "fixtures"],
    });
  });

  it("hands back a document with no earlier form as it was", () => {
    const document = { version: 2, testFiles: [{ folders: ["web"] }] };

    const rewrite = mapEarlierFormsToDocument({ document });

    expect(rewrite).toEqual({
      document: { version: 2, testFiles: [{ folders: ["web"] }] },
      rewritten: [],
    });
  });
});
