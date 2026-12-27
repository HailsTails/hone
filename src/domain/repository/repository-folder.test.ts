import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "./repo-paths.ts";
import {
  compareFolderDepths,
  findDeepestEntry,
  isRepositoryFolder,
  mapFileToDeepestFolder,
} from "./repository-folder.ts";

describe("isRepositoryFolder", () => {
  it.each([".", "src", "apps/web"])("takes %s as a folder of the repository", (text) => {
    const isFolder = isRepositoryFolder(text);

    expect(isFolder).toBe(true);
  });

  it.each(["", "..", "./src", "src/.", "/src"])("refuses %j", (text) => {
    const isFolder = isRepositoryFolder(text);

    expect(isFolder).toBe(false);
  });
});

describe("compareFolderDepths", () => {
  it("puts the repository root before a folder in it, and that before a folder further down", () => {
    const paths = { outer: "web", inner: "web/ui" };
    assert(areRepoPaths(paths));

    const root = compareFolderDepths({ left: ".", right: paths.outer });
    const nested = compareFolderDepths({ left: paths.outer, right: paths.inner });

    expect(root).toBeLessThan(0);
    expect(nested).toBeLessThan(0);
  });
});

describe("mapFileToDeepestFolder", () => {
  it("gives the deepest folder that holds the file, wherever it is listed", () => {
    const paths = { outer: "web", inner: "web/ui", file: "web/ui/button.ts" };
    assert(areRepoPaths(paths));

    const folder = mapFileToDeepestFolder({
      folders: [paths.outer, paths.inner, "."],
      file: paths.file,
    });

    expect(folder).toBe("web/ui");
  });

  it("gives the repository root for a file no other folder holds, even one whose name a folder begins", () => {
    const paths = { web: "web", file: "website/index.ts" };
    assert(areRepoPaths(paths));

    const folder = mapFileToDeepestFolder({ folders: [paths.web, "."], file: paths.file });

    expect(folder).toBe(".");
  });

  it("gives no folder for a file outside every listed one", () => {
    const paths = { web: "web", file: "server/index.ts" };
    assert(areRepoPaths(paths));

    const folder = mapFileToDeepestFolder({ folders: [paths.web], file: paths.file });

    expect(folder).toBeUndefined();
  });
});

describe("findDeepestEntry", () => {
  it.each([
    { name: "a file in no folder of its own", file: "docs/order.ts", entry: "root" },
    { name: "a file in a listed folder", file: "web/order.ts", entry: "web" },
    { name: "a file in the second folder of an entry", file: "server/order.ts", entry: "web" },
    { name: "a file in a folder listed deeper", file: "web/admin/order.ts", entry: "admin" },
    { name: "a listed folder itself", file: "web/admin/", entry: "admin" },
  ])("gives $name the entry of its deepest listed folder", ({ file, entry }) => {
    const paths = { web: "web", server: "server", admin: "web/admin" };
    assert(areRepoPaths(paths));

    const found = findDeepestEntry({
      name: file,
      entries: [
        { folders: ["."], entry: "root" },
        { folders: [paths.web, paths.server], entry: "web" },
        { folders: [paths.admin], entry: "admin" },
      ],
    });

    assert.isDefined(found);
    expect(found.entry).toBe(entry);
  });

  it("gives a file no entry covers none", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const found = findDeepestEntry({
      name: "website/order.ts",
      entries: [{ folders: [paths.web] }],
    });

    expect(found).toBeUndefined();
  });
});
