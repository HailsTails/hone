import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { nestedVersionTwoFoldersOf } from "./checks-nested-repositories.ts";

const ROOT_SETTINGS = "hone.config.json";

const NESTED_SETTINGS = "vendor/lib/hone.config.json";

const NESTED_SOURCE = "vendor/lib/src/a.ts";

const OWN_SOURCE = "src/a.ts";

const NESTED_VERSION_ONE_SETTINGS = "vendor/lib/disciplines.json";

describe("nestedVersionTwoFoldersOf", () => {
  it("names a folder with its own hone.config.json", () => {
    const paths = everyOk({
      entries: [ROOT_SETTINGS, NESTED_SETTINGS, NESTED_SOURCE] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [rootSettings, nestedSettings, nestedSource] = paths.value;

    const nestedVersionTwoFolders = nestedVersionTwoFoldersOf({
      trackedPaths: [rootSettings, nestedSettings, nestedSource],
    });

    expect(nestedVersionTwoFolders).toEqual(["vendor/lib"]);
  });

  it("does not name the repository root's own hone.config.json", () => {
    const paths = everyOk({
      entries: [ROOT_SETTINGS, OWN_SOURCE] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [rootSettings, ownSource] = paths.value;

    const nestedVersionTwoFolders = nestedVersionTwoFoldersOf({
      trackedPaths: [rootSettings, ownSource],
    });

    expect(nestedVersionTwoFolders).toEqual([]);
  });

  it("does not name a folder holding only a version 1 disciplines.json", () => {
    const paths = everyOk({
      entries: [NESTED_SOURCE, NESTED_VERSION_ONE_SETTINGS] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [nestedSource, nestedVersionOneSettings] = paths.value;

    const nestedVersionTwoFolders = nestedVersionTwoFoldersOf({
      trackedPaths: [nestedVersionOneSettings, nestedSource],
    });

    expect(nestedVersionTwoFolders).toEqual([]);
  });
});
