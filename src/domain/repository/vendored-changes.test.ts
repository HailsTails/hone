import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "./repo-paths.ts";
import {
  listVendoredChangePaths,
  listVendoredEdits,
  mapPathsToVendoredFolderChanges,
  VENDORED_CHANGES_WITHOUT_BASE,
  type VendoredChanges,
} from "./vendored-changes.ts";

describe("mapPathsToVendoredFolderChanges", () => {
  it("lists each changed path once under the deepest vendored folder that holds it", () => {
    const paths = {
      outer: "vendor/acme",
      inner: "vendor/acme/parts",
      outerFile: "vendor/acme/index.ts",
      innerFile: "vendor/acme/parts/bolt.ts",
      ownFile: "src/acme/index.ts",
    };
    assert(areRepoPaths(paths));
    const outer = { folder: paths.outer, outsideParty: "acme", version: "1.4.0" };
    const inner = { folder: paths.inner, outsideParty: "bolts", version: "2.0.0" };

    const changes = mapPathsToVendoredFolderChanges({
      paths: [paths.outerFile, paths.innerFile, paths.ownFile, paths.outerFile],
      vendored: [outer, inner],
      vendoredAtBase: [outer, inner],
      excluded: [],
    });

    expect(changes).toEqual([
      { ...outer, since: "same-version", files: [paths.outerFile] },
      { ...inner, since: "same-version", files: [paths.innerFile] },
    ]);
  });

  it("orders a folder's changed paths and leaves out an excluded file and those under an excluded folder", () => {
    const paths = {
      folder: "vendor/acme",
      first: "vendor/acme/a.ts",
      last: "vendor/acme/z.ts",
      excludedFolder: "vendor/acme/docs",
      fileInExcludedFolder: "vendor/acme/docs/guide.md",
      excludedFile: "vendor/acme/b.ts",
    };
    assert(areRepoPaths(paths));
    const acme = { folder: paths.folder, outsideParty: "acme", version: "1.4.0" };

    const changes = mapPathsToVendoredFolderChanges({
      paths: [paths.last, paths.fileInExcludedFolder, paths.excludedFile, paths.first],
      vendored: [acme],
      vendoredAtBase: [acme],
      excluded: [paths.excludedFolder, paths.excludedFile],
    });

    expect(changes).toEqual([{ ...acme, since: "same-version", files: [paths.first, paths.last] }]);
  });

  it.each([
    { state: "moved from another version", version: "1.3.0", atBase: "vendor/acme" },
    { state: "not declared at the base", version: "1.4.0", atBase: "vendor/other" },
  ])("calls a folder $state one with a new version", ({ version, atBase }) => {
    const paths = { folder: "vendor/acme", file: "vendor/acme/a.ts", atBase };
    assert(areRepoPaths(paths));
    const acme = { folder: paths.folder, outsideParty: "acme", version: "1.4.0" };

    const changes = mapPathsToVendoredFolderChanges({
      paths: [paths.file],
      vendored: [acme],
      vendoredAtBase: [{ folder: paths.atBase, outsideParty: "acme", version }],
      excluded: [],
    });

    expect(changes).toEqual([{ ...acme, since: "new-version", files: [paths.file] }]);
  });
});

describe("listVendoredChangePaths", () => {
  it("lists every path changed in a vendored folder, whether its version stayed or not", () => {
    const paths = {
      kept: "vendor/acme",
      edited: "vendor/acme/client.ts",
      bumped: "vendor/payments",
      replaced: "vendor/payments/sdk.ts",
    };
    assert(areRepoPaths(paths));
    const kept = { folder: paths.kept, outsideParty: "acme", version: "1.4.0" };
    const bumped = { folder: paths.bumped, outsideParty: "payments", version: "4.0.0" };
    const changes: VendoredChanges = {
      measured: "yes",
      folders: [
        { ...kept, since: "same-version", files: [paths.edited] },
        { ...bumped, since: "new-version", files: [paths.replaced] },
      ],
    };

    const listed = listVendoredChangePaths(changes);

    expect(listed).toEqual([paths.edited, paths.replaced]);
  });

  it("lists nothing without a base", () => {
    const listed = listVendoredChangePaths(VENDORED_CHANGES_WITHOUT_BASE);

    expect(listed).toEqual([]);
  });
});

describe("listVendoredEdits", () => {
  it("lists the paths changed in a folder whose version stayed, and none in one with a new version", () => {
    const paths = {
      kept: "vendor/acme",
      edited: "vendor/acme/client.ts",
      bumped: "vendor/payments",
      replaced: "vendor/payments/sdk.ts",
    };
    assert(areRepoPaths(paths));
    const kept = { folder: paths.kept, outsideParty: "acme", version: "1.4.0" };
    const bumped = { folder: paths.bumped, outsideParty: "payments", version: "4.0.0" };
    const changes: VendoredChanges = {
      measured: "yes",
      folders: [
        { ...kept, since: "same-version", files: [paths.edited] },
        { ...bumped, since: "new-version", files: [paths.replaced] },
      ],
    };

    const listed = listVendoredEdits(changes);

    expect(listed).toEqual([paths.edited]);
  });

  it("lists nothing without a base", () => {
    const listed = listVendoredEdits(VENDORED_CHANGES_WITHOUT_BASE);

    expect(listed).toEqual([]);
  });
});
