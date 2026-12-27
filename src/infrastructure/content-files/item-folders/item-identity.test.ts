import { describe, expect, it } from "vitest";

import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import {
  createFactsFileName,
  type FileRole,
  mapPathToFileRole,
  type ItemFiles,
  type ItemIdentity,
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

describe("mapPathToIdentity", () => {
  it.each<{ readonly path: string; readonly identity: ItemIdentity }>([
    {
      path: "principles/tests-are-ours.md",
      identity: { kind: "principle", name: "tests-are-ours" },
    },
    {
      path: "rules/written-out-answers.md",
      identity: { kind: "rule", name: "written-out-answers" },
    },
    {
      path: "cases/does-one-job.md",
      identity: { kind: "case", name: "does-one-job" },
    },
    {
      path: "record-kinds/debt.md",
      identity: { kind: "record-kind", name: "debt" },
    },
    {
      path: "typescript/symptoms/date-used-directly.md",
      identity: { kind: "symptom", name: "date-used-directly" },
    },
    {
      path: "typescript/recipes/result-union.md",
      identity: { kind: "recipe", name: "result-union" },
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
      identity: { kind: "rule", name: "written-out-answers" },
    },
    { path: "any-language/symptoms/a/b.json", identity: { kind: "check", name: "b", within: "a" } },
  ])("reads $path as a $identity.kind named by its file", ({ path, identity }) => {
    const read = mapPathToIdentity({ path });

    expect(read).toEqual({ outcome: "ok", value: identity });
  });

  it.each<{ readonly path: string; readonly fault: ItemFault }>([
    { path: "stray.md", fault: { kind: "outside-item-folders" } },
    { path: "notes/stray.md", fault: { kind: "outside-item-folders" } },
    { path: "engines/walker.md", fault: { kind: "outside-item-folders" } },
    { path: "clauses/CD-17/clock-sources.md", fault: { kind: "outside-item-folders" } },
    { path: "typescript/symptoms/a/b/c.md", fault: { kind: "outside-item-folders" } },
    { path: "typescript/other/a.md", fault: { kind: "outside-item-folders" } },
    {
      path: "principles/Not A Name.md",
      fault: { kind: "item-name-malformed", name: "Not A Name" },
    },
    { path: "record-kinds/lien.md", fault: { kind: "record-kind-unknown", name: "lien" } },
    {
      path: "typescript/symptoms/Bad Symptom/b.md",
      fault: { kind: "symptom-folder-malformed", folder: "Bad Symptom" },
    },
    { path: "typescript/recipes/a/b/c.md", fault: { kind: "outside-item-folders" } },
    {
      path: "typescript/recipes/Bad Recipe/b.md",
      fault: { kind: "recipe-folder-malformed", folder: "Bad Recipe" },
    },
    {
      path: "typescript/recipes/a/Bad Example.md",
      fault: { kind: "item-name-malformed", name: "Bad Example" },
    },
    {
      path: "typescript/symptoms/a/Bad Check.md",
      fault: { kind: "item-name-malformed", name: "Bad Check" },
    },
  ])("refuses $path as $fault.kind", ({ path, fault }) => {
    const read = mapPathToIdentity({ path });

    expect(read).toEqual({ outcome: "failed", error: fault });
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
          identity: { kind: "principle", name: "tests-are-ours" },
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
          identity: { kind: "rule", name: "written-out-answers" },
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
        detail: { kind: "item", fault: { kind: "page-missing", page: "does-one-job.md" } },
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
        detail: { kind: "item", fault: { kind: "outside-item-folders" } },
      },
    });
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
