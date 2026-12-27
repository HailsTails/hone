import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { mapFolderRolesToFaults } from "./folder-roles.ts";

describe("mapFolderRolesToFaults", () => {
  it("refuses a name that holds both roles in one folder, once", () => {
    const paths = { web: "web", server: "server" };
    assert(areRepoPaths(paths));

    const faults = mapFolderRolesToFaults({
      testFolders: [{ folders: [paths.web, paths.server], names: ["held"] }],
      fixtures: [{ folders: ["."], names: ["held", "samples"] }],
    });

    expect(faults).toEqual([{ kind: "folder-in-two-roles", folder: "held" }]);
  });

  it("refuses a name whose fixtures entry sits deeper than its test files entry", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const faults = mapFolderRolesToFaults({
      testFolders: [{ folders: ["."], names: ["held"] }],
      fixtures: [{ folders: [paths.web], names: ["held"] }],
    });

    expect(faults).toEqual([{ kind: "folder-in-two-roles", folder: "held" }]);
  });

  it("lets two folders give one name different roles", () => {
    const paths = { web: "web", server: "server" };
    assert(areRepoPaths(paths));

    const faults = mapFolderRolesToFaults({
      testFolders: [{ folders: [paths.web], names: ["held"] }],
      fixtures: [
        { folders: ["."], names: ["held"] },
        { folders: [paths.web], names: [] },
      ],
    });

    expect(faults).toEqual([]);
  });
});
