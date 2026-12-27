import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../repository/repo-paths.ts";
import { createNamingOptions } from "./check-options.ts";
import { createFolderCheckOptions } from "./folder-check-options.ts";

describe("createFolderCheckOptions", () => {
  it("gives each listed folder its file name casings, outer folders first", () => {
    const paths = { inner: "web/ui", outer: "web" };
    assert(areRepoPaths(paths));

    const options = createFolderCheckOptions({
      address: "name-off-its-casing#filename-case",
      casing: [
        { folders: [paths.inner], files: ["PascalCase"] },
        { folders: [paths.outer, "."], files: ["camelCase", "snake_case"] },
      ],
    });

    expect(options).toEqual([
      {
        folder: ".",
        checkOptions: { kind: "filename-case", casings: ["camelCase", "snake_case"] },
      },
      {
        folder: "web",
        checkOptions: { kind: "filename-case", casings: ["camelCase", "snake_case"] },
      },
      { folder: "web/ui", checkOptions: { kind: "filename-case", casings: ["PascalCase"] } },
    ]);
  });

  it("gives a folder whose own entry chooses no file name casing the default, not its outer folder's", () => {
    const paths = { ui: "web/ui" };
    assert(areRepoPaths(paths));

    const options = createFolderCheckOptions({
      address: "name-off-its-casing#filename-case",
      casing: [
        { folders: [paths.ui], identifiers: { type: ["PascalCase"] } },
        { folders: ["."], files: ["snake_case"] },
      ],
    });

    expect(options).toEqual([
      { folder: ".", checkOptions: { kind: "filename-case", casings: ["snake_case"] } },
      {
        folder: "web/ui",
        checkOptions: { kind: "filename-case", casings: ["kebab-case", "PascalCase"] },
      },
    ]);
  });

  it("gives no folder options when no entry chooses a file name casing", () => {
    const options = createFolderCheckOptions({
      address: "name-off-its-casing#filename-case",
      casing: [{ folders: ["."], identifiers: { type: ["PascalCase"] } }],
    });

    expect(options).toEqual([]);
  });

  it("gives each listed folder its identifier casings, and the default where its entry chooses none", () => {
    const paths = { server: "server", web: "web" };
    assert(areRepoPaths(paths));
    const chosen = createNamingOptions({ variable: ["snake_case"], type: ["PascalCase"] });
    const defaults = createNamingOptions({});

    const options = createFolderCheckOptions({
      address: "name-off-its-casing#naming-convention",
      casing: [
        {
          folders: [paths.server],
          identifiers: { variable: ["snake_case"], type: ["PascalCase"] },
        },
        { folders: [paths.web], files: ["PascalCase"] },
      ],
    });

    expect(options).toEqual([
      { folder: "server", checkOptions: chosen },
      { folder: "web", checkOptions: defaults },
    ]);
  });

  it("gives the identifier check no folder options when every entry chooses only file names", () => {
    const options = createFolderCheckOptions({
      address: "name-off-its-casing#naming-convention",
      casing: [{ folders: ["."], files: ["snake_case"] }],
    });

    expect(options).toEqual([]);
  });

  it("gives no folder options to a check that judges no casing", () => {
    const options = createFolderCheckOptions({
      address: "positional-parameters#parameter-count",
      casing: [{ folders: ["."], files: ["snake_case"] }],
    });

    expect(options).toEqual([]);
  });
});
