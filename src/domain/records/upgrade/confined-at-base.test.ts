import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { mapBaseSelectionToConfined, mapConfinedToPackages } from "./confined-at-base.ts";

describe("mapBaseSelectionToConfined", () => {
  it("confines no package when the base holds no version 1 settings", () => {
    const confined = mapBaseSelectionToConfined({ selection: { presence: "absent-from-base" } });

    expect(confined).toEqual({ confined: "listed", packages: [] });
  });

  it("confines the packages the base's selection lists", () => {
    const importBoundaries = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-19"),
      clause: clauseIdOf("import-boundaries"),
    };

    const confined = mapBaseSelectionToConfined({
      selection: {
        presence: "present-in-base",
        selection: {
          version: 1,
          ruleSets: [],
          clauses: [[importBoundaries, { state: "run", mechanism: "walker" }]],
          exclude: [],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings: [[importBoundaries, { confinedPackages: ["uuid"] }]],
          checkEditions: "pinned",
        },
      },
    });

    expect(confined).toEqual({ confined: "listed", packages: ["uuid"] });
  });

  it("reads confinement as unreadable when the base's confinedPackages is not a list of names", () => {
    const importBoundaries = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-19"),
      clause: clauseIdOf("import-boundaries"),
    };

    const confined = mapBaseSelectionToConfined({
      selection: {
        presence: "present-in-base",
        selection: {
          version: 1,
          ruleSets: [],
          clauses: [[importBoundaries, { state: "run", mechanism: "walker" }]],
          exclude: [],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings: [[importBoundaries, { confinedPackages: ["uuid", 3] }]],
          checkEditions: "pinned",
        },
      },
    });

    expect(confined).toEqual({ confined: "unreadable" });
  });

  it("confines no package when the base's selection holds a clause the head removed and no settings", () => {
    const loops = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-15"),
      clause: clauseIdOf("loops"),
    };
    const removed = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-99"),
      clause: clauseIdOf("removed"),
    };

    const confined = mapBaseSelectionToConfined({
      selection: {
        presence: "present-in-base",
        selection: {
          version: 1,
          ruleSets: [],
          clauses: [
            [loops, { state: "run", mechanism: "walker" }],
            [removed, { state: "run", mechanism: "walker" }],
          ],
          exclude: [],
          eslintConfigRoots: [],
          fileExceptionWhyChains: "required",
          reportOutput: "full",
          assessment: { forfeiture: "this-run" },
          clauseSettings: [],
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
