import { assert, describe, expect, it } from "vitest";

import { createMemberClauseIndex } from "../../rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../rule-set/upgrade/create-clause-address.ts";
import { mapSelectionToConfinedPackages } from "./selection-mapping.ts";

describe("mapSelectionToConfinedPackages", () => {
  it("lists the packages a selection confines, leaving the clause's edition pin aside", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");

    const confined = mapSelectionToConfinedPackages({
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
            {
              clause: importBoundaries.value,
              values: { confinedPackages: ["uuid", "zod"], edition: "1" },
            },
          ],
        }),
        checkEditions: "pinned",
      },
    });

    expect(confined).toEqual({ confined: "listed", packages: ["uuid", "zod"] });
  });

  it("lists no packages for a selection that confines none", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");

    const confined = mapSelectionToConfinedPackages({
      selection: {
        version: 1,
        ruleSets: [],
        clauses: createMemberClauseIndex({
          members: [{ clause: loops.value, choice: { state: "run", mechanism: "walker" } }],
        }),
        exclude: [],
        eslintConfigRoots: [],
        fileExceptionWhyChains: "required",
        reportOutput: "full",
        assessment: { forfeiture: "this-run" },
        clauseSettings: createMemberClauseIndex({
          members: [{ clause: loops.value, values: { edition: "1" } }],
        }),
        checkEditions: "pinned",
      },
    });

    expect(confined).toEqual({ confined: "listed", packages: [] });
  });

  it("reads every confinedPackages that is not a list of package names as unreadable, naming each clause and carrying the readable packages", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const names = createClauseAddress("CD-1#names");
    assert(names.outcome === "ok");

    const confined = mapSelectionToConfinedPackages({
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
            { clause: loops.value, values: { confinedPackages: "zod" } },
            { clause: names.value, values: { confinedPackages: ["eslint"] } },
          ],
        }),
        checkEditions: "pinned",
      },
    });

    expect(confined).toEqual({
      confined: "unreadable",
      clauses: [importBoundaries.value, loops.value],
      packages: ["eslint"],
    });
  });

  it.each(["lodash/fp", "@/lib"])(
    "reads a confinedPackages naming %s, which is no package's bare name, as unreadable",
    (entry) => {
      const importBoundaries = createClauseAddress("CD-19#import-boundaries");
      assert(importBoundaries.outcome === "ok");

      const confined = mapSelectionToConfinedPackages({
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
            members: [{ clause: importBoundaries.value, values: { confinedPackages: [entry] } }],
          }),
          checkEditions: "pinned",
        },
      });

      expect(confined).toEqual({
        confined: "unreadable",
        clauses: [importBoundaries.value],
        packages: [],
      });
    },
  );
});
