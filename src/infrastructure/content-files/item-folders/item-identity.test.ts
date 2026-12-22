import { describe, expect, it } from "vitest";

import {
  createAbsentFactsRefusal,
  createFactsFileName,
  type FileRole,
  mapPathToFileRole,
  type ItemFiles,
  type ItemHolder,
  type ItemIdentity,
  mapPathToHolder,
  mapPathToIdentity,
  mapPathsToItemFiles,
} from "./item-identity.ts";

describe("mapPathToFileRole", () => {
  it.each<{ readonly path: string; readonly role: FileRole }>([
    { path: "principles/tests-are-ours.md", role: "page" },
    { path: "principles/tests-are-ours.json", role: "facts" },
    { path: "typescript/symptoms/date-used-directly/clock-sources.md", role: "page" },
    { path: "typescript/symptoms/date-used-directly/clock-sources.json", role: "facts" },
    { path: "principles/notes.txt", role: "other" },
    { path: "principles/README.md", role: "other" },
    { path: "typescript/symptoms/README.md", role: "other" },
    { path: "typescript/notes.txt", role: "other" },
    { path: "typescript/symptoms.json", role: "other" },
    { path: "typescript/symptoms.md", role: "other" },
    { path: "principles.md", role: "other" },
    { path: "CD-17/CHECKS.md", role: "other" },
    { path: "notes/stray.md", role: "other" },
    { path: "rules/written-out-answers.md", role: "page" },
    { path: "typescript/recipes/result-union.md", role: "page" },
    { path: "typescript/symptoms/a/b/c.md", role: "page" },
  ])("gives $path the role $role", ({ path, role }) => {
    const given = mapPathToFileRole({ path });

    expect(given).toBe(role);
  });
});

describe("mapPathToHolder", () => {
  it.each<{ readonly path: string; readonly holder: ItemHolder }>([
    { path: "typescript/vocabulary/over.md", holder: "vocabulary" },
    { path: "typescript/vocabulary/over.json", holder: "vocabulary" },
    { path: "typescript/vocabulary.md", holder: "catalogue" },
    { path: "typescript/symptoms/long-function.md", holder: "catalogue" },
    { path: "vocabulary/over.md", holder: "catalogue" },
    { path: "principles/tests-are-ours.md", holder: "catalogue" },
  ])("gives $path to the $holder", ({ path, holder }) => {
    const held = mapPathToHolder({ path });

    expect(held).toBe(holder);
  });
});

describe("mapPathToIdentity", () => {
  it.each<{ readonly path: string; readonly identity: ItemIdentity }>([
    {
      path: "principles/tests-are-ours.md",
      identity: { kind: "principle", name: "tests-are-ours", within: undefined },
    },
    {
      path: "rules/written-out-answers.md",
      identity: { kind: "rule", name: "written-out-answers", within: undefined },
    },
    {
      path: "cases/does-one-job.md",
      identity: { kind: "case", name: "does-one-job", within: undefined },
    },
    {
      path: "record-kinds/debt.md",
      identity: { kind: "record-kind", name: "debt", within: undefined },
    },
    {
      path: "typescript/symptoms/date-used-directly.md",
      identity: { kind: "symptom", name: "date-used-directly", within: undefined },
    },
    {
      path: "typescript/recipes/result-union.md",
      identity: { kind: "recipe", name: "result-union", within: undefined },
    },
    {
      path: "typescript/vocabulary/over.md",
      identity: { kind: "term", name: "over", within: undefined },
    },
    {
      path: "typescript/symptoms/date-used-directly/clock-sources.md",
      identity: { kind: "check", name: "clock-sources", within: "date-used-directly" },
    },
    {
      path: "typescript/recipes/result-union/a-throw.md",
      identity: { kind: "example", name: "a-throw", within: "result-union" },
    },
    { path: "any-language/symptoms/a/b.md", identity: { kind: "check", name: "b", within: "a" } },
    {
      path: "rules/written-out-answers.json",
      identity: { kind: "rule", name: "written-out-answers", within: undefined },
    },
    { path: "any-language/symptoms/a/b.json", identity: { kind: "check", name: "b", within: "a" } },
  ])("reads $path as a $identity.kind named by its file", ({ path, identity }) => {
    const read = mapPathToIdentity({ path });

    expect(read).toEqual({ outcome: "ok", value: identity });
  });

  it.each<{ readonly path: string; readonly refusal: string }>([
    { path: "stray.md", refusal: "sits where no kind of item is kept" },
    { path: "notes/stray.md", refusal: "sits where no kind of item is kept" },
    { path: "engines/walker.md", refusal: "sits where no kind of item is kept" },
    { path: "clauses/CD-17/clock-sources.md", refusal: "sits where no kind of item is kept" },
    { path: "typescript/symptoms/a/b/c.md", refusal: "sits where no kind of item is kept" },
    { path: "typescript/other/a.md", refusal: "sits where no kind of item is kept" },
    { path: "principles/Not A Name.md", refusal: "Not A Name is not a lower-case hyphenated name" },
    { path: "record-kinds/lien.md", refusal: "lien is not the name of a record kind" },
    {
      path: "typescript/symptoms/Bad Symptom/b.md",
      refusal:
        "Bad Symptom is not a lower-case hyphenated name, and a check sits in the folder of its symptom",
    },
    { path: "typescript/recipes/a/b/c.md", refusal: "sits where no kind of item is kept" },
    {
      path: "typescript/recipes/Bad Recipe/b.md",
      refusal:
        "Bad Recipe is not a lower-case hyphenated name, and an example sits in the folder of its recipe",
    },
    {
      path: "typescript/recipes/a/Bad Example.md",
      refusal: "Bad Example is not a lower-case hyphenated name",
    },
    {
      path: "typescript/symptoms/a/Bad Check.md",
      refusal: "Bad Check is not a lower-case hyphenated name",
    },
  ])("refuses $path: $refusal", ({ path, refusal }) => {
    const read = mapPathToIdentity({ path });

    expect(read).toEqual({ outcome: "failed", error: { refusal } });
  });
});

describe("mapPathsToItemFiles", () => {
  it("pairs each page with the facts file of its name beside it, leaving other files out", () => {
    const paths = [
      "README.md",
      "principles/README.md",
      "principles/tests-are-ours.json",
      "principles/tests-are-ours.md",
      "typescript/symptoms/a/b.json",
      "typescript/symptoms/a/b.md",
    ];

    const paired = mapPathsToItemFiles({ paths });

    expect(paired).toEqual({
      outcome: "ok",
      value: [
        {
          identity: { kind: "principle", name: "tests-are-ours", within: undefined },
          page: "principles/tests-are-ours.md",
          facts: "principles/tests-are-ours.json",
          factsFile: "present",
        },
        {
          identity: { kind: "check", name: "b", within: "a" },
          page: "typescript/symptoms/a/b.md",
          facts: "typescript/symptoms/a/b.json",
          factsFile: "present",
        },
      ],
    });
  });

  it("pairs a page whose facts file is not beside it with its facts file absent", () => {
    const paths = ["rules/written-out-answers.md"];

    const paired = mapPathsToItemFiles({ paths });

    expect(paired).toEqual({
      outcome: "ok",
      value: [
        {
          identity: { kind: "rule", name: "written-out-answers", within: undefined },
          page: "rules/written-out-answers.md",
          facts: "rules/written-out-answers.json",
          factsFile: "absent",
        },
      ],
    });
  });

  it("refuses a facts file with no page beside it, naming it", () => {
    const paths = ["cases/does-one-job.json", "rules/written-out-answers.md"];

    const paired = mapPathsToItemFiles({ paths });

    expect(paired).toEqual({
      outcome: "failed",
      error: {
        path: "cases/does-one-job.json",
        refusal: "has no does-one-job.md beside it to hold its title and prose",
      },
    });
  });
});

describe("mapPathsToItemFiles on a page where no item is kept", () => {
  it("refuses the page, naming it", () => {
    const paths = ["typescript/symptoms/a/b/c.md"];

    const paired = mapPathsToItemFiles({ paths });

    expect(paired).toEqual({
      outcome: "failed",
      error: {
        path: "typescript/symptoms/a/b/c.md",
        refusal: "sits where no kind of item is kept",
      },
    });
  });
});

describe("createAbsentFactsRefusal", () => {
  it("names the facts file the page lacks", () => {
    const files: ItemFiles = {
      identity: { kind: "case", name: "does-one-job", within: undefined },
      page: "cases/does-one-job.md",
      facts: "cases/does-one-job.json",
      factsFile: "absent",
    };

    const refusal = createAbsentFactsRefusal({ files });

    expect(refusal).toBe("has no does-one-job.json beside it to hold its facts");
  });
});

describe("createFactsFileName", () => {
  it("names the facts file beside the page, without its folders", () => {
    const files: ItemFiles = {
      identity: { kind: "check", name: "b", within: "a" },
      page: "typescript/symptoms/a/b.md",
      facts: "typescript/symptoms/a/b.json",
      factsFile: "present",
    };

    const name = createFactsFileName({ files });

    expect(name).toBe("b.json");
  });
});
