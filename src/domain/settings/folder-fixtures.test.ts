import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../repository/repo-paths.ts";
import { findFolderFixtures } from "./folder-fixtures.ts";

describe("findFolderFixtures", () => {
  it.each([
    {
      name: "a file in no folder of its own",
      file: "server/order.ts",
      entry: { folders: ["."], names: ["samples"] },
    },
    {
      name: "a file in a listed folder",
      file: "web/order.ts",
      entry: { folders: ["web"], names: ["cases"] },
    },
    {
      name: "a file in a folder listed deeper",
      file: "web/admin/order.ts",
      entry: { folders: ["web/admin"], names: [] },
    },
  ])("gives $name the entry of its deepest listed folder", ({ file, entry }) => {
    const paths = { web: "web", admin: "web/admin" };
    assert(areRepoPaths(paths));
    const fixtures = [
      { folders: ["."], names: ["samples"] },
      { folders: [paths.web], names: ["cases"] },
      { folders: [paths.admin], names: [] },
    ] as const;

    const found = findFolderFixtures({ name: file, fixtures });

    expect(found).toEqual(entry);
  });

  it("gives a file no entry covers none", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const found = findFolderFixtures({
      name: "website/order.ts",
      fixtures: [{ folders: [paths.web], names: ["cases"] }],
    });

    expect(found).toBeUndefined();
  });
});
