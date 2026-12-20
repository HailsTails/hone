import { assert, describe, expect, it } from "vitest";

import { createMemberClauseIndex } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import { mapBaseSelectionToConfined, mapConfinedToPackages } from "./confined-at-base.ts";

describe("mapBaseSelectionToConfined", () => {
  it("confines no package when the base holds no version 1 settings", () => {
    const confined = mapBaseSelectionToConfined({ selection: { presence: "absent-from-base" } });

    expect(confined).toEqual({ confined: "listed", packages: [] });
  });

  it("confines the packages the base's selection lists", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");

    const confined = mapBaseSelectionToConfined({
      selection: {
        presence: "present-in-base",
        selection: {
          version: 1,
          ruleSets: [],
          clauses: createMemberClauseIndex({
            members: [
              { clause: importBoundaries.value, choice: { state: "run", mechanism: "walker" } },
            ],
          }),
          exclude: [],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings: createMemberClauseIndex({
            members: [{ clause: importBoundaries.value, values: { confinedPackages: ["uuid"] } }],
          }),
          checkEditions: "pinned",
        },
      },
    });

    expect(confined).toEqual({ confined: "listed", packages: ["uuid"] });
  });

  it("reads confinement as unreadable when the base's confinedPackages is not a list of names", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");

    const confined = mapBaseSelectionToConfined({
      selection: {
        presence: "present-in-base",
        selection: {
          version: 1,
          ruleSets: [],
          clauses: createMemberClauseIndex({
            members: [
              { clause: importBoundaries.value, choice: { state: "run", mechanism: "walker" } },
            ],
          }),
          exclude: [],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings: createMemberClauseIndex({
            members: [
              { clause: importBoundaries.value, values: { confinedPackages: ["uuid", 3] } },
            ],
          }),
          checkEditions: "pinned",
        },
      },
    });

    expect(confined).toEqual({ confined: "unreadable" });
  });

  it("confines no package when the base's selection holds a clause the head removed and no settings", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-99#removed"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, removed] = addresses.value;

    const confined = mapBaseSelectionToConfined({
      selection: {
        presence: "present-in-base",
        selection: {
          version: 1,
          ruleSets: [],
          clauses: createMemberClauseIndex({
            members: [
              { clause: loops, choice: { state: "run", mechanism: "walker" } },
              { clause: removed, choice: { state: "run", mechanism: "walker" } },
            ],
          }),
          exclude: [],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings: createMemberClauseIndex({ members: [] }),
          checkEditions: "pinned",
        },
      },
    });

    expect(confined).toEqual({ confined: "listed", packages: [] });
  });

  it("reads confinement as unreadable when the base's settings cannot be read", () => {
    const confined = mapBaseSelectionToConfined({ selection: { presence: "unreadable-in-base" } });

    expect(confined).toEqual({ confined: "unreadable" });
  });
});

describe("mapConfinedToPackages", () => {
  it("gives the listed packages", () => {
    const packages = mapConfinedToPackages({
      confined: { confined: "listed", packages: ["uuid"] },
    });

    expect(packages).toEqual(["uuid"]);
  });

  it("gives no package when confinement is unreadable", () => {
    const packages = mapConfinedToPackages({ confined: { confined: "unreadable" } });

    expect(packages).toEqual([]);
  });
});
