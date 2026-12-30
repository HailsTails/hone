import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../repository/repo-paths.ts";
import { createJudgingCasing } from "./judging-casing.ts";

describe("createJudgingCasing", () => {
  it("gives a file name check the casings of the file's deepest listed folder", () => {
    const paths = { web: "web", ui: "web/ui", shared: "shared", file: "web/ui/order.ts" };
    assert(areRepoPaths(paths));

    const findJudgingCasing = createJudgingCasing({
      casing: [
        { folders: [".", paths.web], files: ["kebab-case"] },
        { folders: [paths.shared, paths.ui], files: ["PascalCase", "camelCase"] },
      ],
    });

    const judging = findJudgingCasing({
      check: "name-off-its-casing#filename-case",
      file: paths.file,
    });

    expect(judging).toEqual({
      reach: "files",
      folder: "web/ui",
      casings: ["PascalCase", "camelCase"],
    });
  });

  it("gives an identifier check the kinds and casings its folder chose", () => {
    const paths = { file: "src/order.ts" };
    assert(areRepoPaths(paths));

    const findJudgingCasing = createJudgingCasing({
      casing: [
        { folders: ["."], files: ["kebab-case"], identifiers: { constant: ["snake_case"] } },
      ],
    });

    const judging = findJudgingCasing({
      check: "name-off-its-casing#naming-convention",
      file: paths.file,
    });

    expect(judging).toEqual({
      reach: "identifiers",
      folder: ".",
      casings: { constant: ["snake_case"] },
    });
  });

  it.each([
    {
      name: "a file name check whose folder chose identifiers only",
      check: "name-off-its-casing#filename-case",
      entry: { identifiers: { type: ["PascalCase"] } },
    },
    {
      name: "an identifier check whose folder chose file names only",
      check: "name-off-its-casing#naming-convention",
      entry: { files: ["snake_case"] },
    },
    {
      name: "an identifier check whose folder names no kind",
      check: "name-off-its-casing#naming-convention",
      entry: { files: ["snake_case"], identifiers: {} },
    },
    {
      name: "a check that reads no casing",
      check: "class-authoring#class-declaration",
      entry: { files: ["snake_case"], identifiers: { type: ["PascalCase"] } },
    },
  ] as const)("gives nothing to $name", ({ check, entry }) => {
    const paths = { web: "web", file: "web/order.ts" };
    assert(areRepoPaths(paths));

    const findJudgingCasing = createJudgingCasing({
      casing: [{ folders: [paths.web], ...entry }],
    });

    const judging = findJudgingCasing({ check, file: paths.file });

    expect(judging).toBeUndefined();
  });

  it("gives nothing to a file in no listed folder", () => {
    const paths = { web: "web", file: "server/order.ts" };
    assert(areRepoPaths(paths));

    const findJudgingCasing = createJudgingCasing({
      casing: [{ folders: [paths.web], files: ["PascalCase"] }],
    });

    const judging = findJudgingCasing({
      check: "name-off-its-casing#filename-case",
      file: paths.file,
    });

    expect(judging).toBeUndefined();
  });
});
