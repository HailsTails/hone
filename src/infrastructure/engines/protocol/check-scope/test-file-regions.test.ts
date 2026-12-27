import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { DEFAULT_TEST_FILES, type TestFiles } from "../../../../domain/settings/test-files.ts";
import { createTestFileRegions, mapFolderToSlicePlace } from "./test-file-regions.ts";

describe("mapFolderToSlicePlace", () => {
  it.each([
    { folder: "packages", place: { kind: "around-the-slice" } },
    { folder: "packages/app", place: { kind: "around-the-slice" } },
    { folder: "packages/app/[id]", place: { kind: "inside-the-slice", prefix: "\\[id\\]/" } },
    { folder: "packages/app-ui", place: { kind: "beside-the-slice" } },
    { folder: "packages/ap", place: { kind: "beside-the-slice" } },
  ])("places $folder against packages/app", ({ folder, place }) => {
    const paths = { folder, slice: "packages/app" };
    assert(areRepoPaths(paths));

    const placed = mapFolderToSlicePlace({ folder: paths.folder, sliceDirectory: paths.slice });

    expect(placed).toEqual(place);
  });
});

describe("createTestFileRegions", () => {
  it("gives a repository whose folders name no tests of their own one region", () => {
    const regions = createTestFileRegions({
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
    });

    expect(regions).toEqual([
      {
        within: ".",
        directory: undefined,
        prefix: "",
        names: DEFAULT_TEST_FILES,
        regionsBelow: [],
      },
    ]);
  });

  it("gives each folder that names its own tests a region, and leaves the regions below out of it", () => {
    const paths = { web: "web", admin: "web/admin" };
    assert(areRepoPaths(paths));
    const web = {
      within: paths.web,
      suffixes: ["check"],
      folders: [],
      integrationSuffixes: [],
    } as const;
    const admin = {
      within: paths.admin,
      suffixes: ["proof"],
      folders: [],
      integrationSuffixes: [],
    } as const;
    const testFiles: TestFiles = { ...DEFAULT_TEST_FILES, inFolders: [web, admin] };

    const regions = createTestFileRegions({ testFiles, sliceDirectory: undefined });

    expect(regions).toEqual([
      {
        within: ".",
        directory: undefined,
        prefix: "",
        names: testFiles,
        regionsBelow: ["web/**", "web/admin/**"],
      },
      {
        within: "web",
        directory: "web",
        prefix: "web/",
        names: web,
        regionsBelow: ["web/admin/**"],
      },
      {
        within: "web/admin",
        directory: "web/admin",
        prefix: "web/admin/",
        names: admin,
        regionsBelow: [],
      },
    ]);
  });

  it("reads a slice by the deepest folder around it, and drops a folder beside it", () => {
    const paths = { slice: "packages/app", packages: "packages", app: "packages/app", web: "web" };
    assert(areRepoPaths(paths));
    const app = {
      within: paths.app,
      suffixes: ["app-check"],
      folders: [],
      integrationSuffixes: [],
    } as const;
    const testFiles: TestFiles = {
      ...DEFAULT_TEST_FILES,
      inFolders: [
        { ...app, within: paths.packages, suffixes: ["packages-check"] },
        app,
        { ...app, within: paths.web, suffixes: ["web-check"] },
      ],
    };

    const regions = createTestFileRegions({ testFiles, sliceDirectory: paths.slice });

    expect(regions).toEqual([
      { within: ".", directory: "packages/app", prefix: "", names: app, regionsBelow: [] },
    ]);
  });
});
