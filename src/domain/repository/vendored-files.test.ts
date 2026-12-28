import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "./repo-paths.ts";
import { mapNameToVendoredPlace, mapVendoredFilesToFolders } from "./vendored-files.ts";

describe("mapNameToVendoredPlace", () => {
  it.each([
    { name: "a file in the folder", file: "vendor/sdk/client.ts", place: "vendored" },
    { name: "a file further down", file: "vendor/sdk/http/client.ts", place: "vendored" },
    { name: "a name Hone can't hold", file: "vendor/sdk/z\uDCFF.ts", place: "vendored" },
    { name: "a file beside the folder", file: "vendor/client.ts", place: "checked" },
    { name: "a folder sharing its prefix", file: "vendor/sdk-ours/client.ts", place: "checked" },
  ] as const)("places $name as $place", ({ file, place }) => {
    const paths = { folder: "vendor/sdk" };
    assert(areRepoPaths(paths));

    const placed = mapNameToVendoredPlace({ name: file, vendored: [paths] });

    expect(placed).toBe(place);
  });
});

describe("mapVendoredFilesToFolders", () => {
  it("counts each file once, in its deepest declared folder, and leaves out a folder holding none", () => {
    const folders = { sdk: "vendor/sdk", plugin: "vendor/sdk/plugin", unused: "vendor/unused" };
    assert(areRepoPaths(folders));
    const files = {
      client: "vendor/sdk/client.ts",
      server: "vendor/sdk/server.ts",
      pluginEntry: "vendor/sdk/plugin/entry.ts",
    };
    assert(areRepoPaths(files));

    const counted = mapVendoredFilesToFolders({
      files: [files.client, files.pluginEntry, files.server],
      vendored: [{ folder: folders.sdk }, { folder: folders.plugin }, { folder: folders.unused }],
    });

    expect(counted).toEqual([
      { folder: "vendor/sdk", files: 2 },
      { folder: "vendor/sdk/plugin", files: 1 },
    ]);
  });
});
