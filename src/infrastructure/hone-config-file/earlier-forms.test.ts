import { describe, expect, it } from "vitest";

import { findEarlierForms, mapEarlierFormsToDocument } from "./earlier-forms.ts";

describe("findEarlierForms", () => {
  it("names testFiles declared as one object", () => {
    const forms = findEarlierForms({
      document: { testFiles: { suffixes: ["spec"], folders: [] } },
    });

    expect(forms).toEqual(["testFiles"]);
  });

  it.each([
    { name: "a list of entries", document: { testFiles: [{ folders: ["."] }] } },
    { name: "no test files", document: { version: 2 } },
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

  it("leaves out the integration suffixes the object left out", () => {
    const document = { testFiles: { suffixes: ["spec"], folders: [] } };

    const rewrite = mapEarlierFormsToDocument({ document });

    expect(rewrite).toEqual({
      document: { testFiles: [{ folders: ["."], suffixes: ["spec"], testFolders: [] }] },
      rewritten: ["testFiles"],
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
