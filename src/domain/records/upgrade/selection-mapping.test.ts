import { assert, describe, expect, it } from "vitest";

import type { Check } from "../../language-layer/symptom-catalogue.ts";
import { createClauseIndex, TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createMemberClauseIndex } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../settings/selection/selection-file.ts";
import type { ClauseChecks } from "./clause-checks.ts";
import { mapSelectionToVersionTwo, mapSelectionToConfinedPackages } from "./selection-mapping.ts";

const createSelection = (
  parts: Pick<ConsumerSelectionFile, "clauses" | "clauseSettings">,
): ConsumerSelectionFile => ({
  version: 1,
  ruleSets: [],
  clauses: parts.clauses,
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: parts.clauseSettings,
  checkEditions: "pinned",
});

const IMPORT_BOUNDARIES_CHECKS = [
  {
    name: "import-or-require",
    symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
    page: "outside-import-past-a-boundary/import-or-require.md",
    engines: [{ name: "walker" }],
    forms: [],
    findingSpecifics: [],
  } satisfies Check,
];

const EXPECTED_VERSION_TWO = {
  exclude: [],
  ruleSets: [],
  checks: [
    {
      address: {
        ruleSet: "hone",
        check: "outside-import-past-a-boundary#import-or-require",
      },
      state: { state: "run", engine: "walker" },
    },
  ],
  forfeiture: "this-run",
  forfeitureOverrides: [],
  reportOutput: "full",
  checkEditions: "pinned",
  eslintConfigLookup: { lookup: "detected" },
  eslintConfigRoots: [],
  conventions: {
    conventions: {
      generated: [],
      layers: [],
      testFiles: {
        suffixes: ["test", "spec"],
        folders: [],
        integrationSuffixes: ["integration"],
      },
      fixtures: [],
    },
    declared: [],
  },
};

describe("mapSelectionToVersionTwo", () => {
  it("maps a version 1 selection's a run clause to its check's run state", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [[importBoundaries.value, IMPORT_BOUNDARIES_CHECKS]],
    });

    const mapped = mapSelectionToVersionTwo({
      selection: createSelection({
        clauses: createMemberClauseIndex({
          members: [
            { clause: importBoundaries.value, choice: { state: "run", mechanism: "walker" } },
          ],
        }),
        clauseSettings: createMemberClauseIndex({ members: [] }),
      }),
      versionOne: { clauseChecks },
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: { settings: { ...EXPECTED_VERSION_TWO, checkSettings: [] }, drops: [] },
    });
  });

  it("names the optional file exception why chains it drops, since version 2 has no setting for them", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [[importBoundaries.value, IMPORT_BOUNDARIES_CHECKS]],
    });

    const mapped = mapSelectionToVersionTwo({
      selection: {
        ...createSelection({
          clauses: createMemberClauseIndex({
            members: [
              { clause: importBoundaries.value, choice: { state: "run", mechanism: "walker" } },
            ],
          }),
          clauseSettings: createMemberClauseIndex({ members: [] }),
        }),
        fileExceptionWhyChains: "optional",
      },
      versionOne: { clauseChecks },
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        settings: { ...EXPECTED_VERSION_TWO, checkSettings: [] },
        drops: [{ kind: "file-exception-why-chains", value: "optional" }],
      },
    });
  });

  it("maps a version 1 selection's a clause's confined packages to its check's confined outside dependencies", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [[importBoundaries.value, IMPORT_BOUNDARIES_CHECKS]],
    });

    const mapped = mapSelectionToVersionTwo({
      selection: createSelection({
        clauses: createMemberClauseIndex({
          members: [
            { clause: importBoundaries.value, choice: { state: "run", mechanism: "walker" } },
          ],
        }),
        clauseSettings: createMemberClauseIndex({
          members: [{ clause: importBoundaries.value, values: { confinedPackages: ["uuid"] } }],
        }),
      }),
      versionOne: { clauseChecks },
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        settings: {
          ...EXPECTED_VERSION_TWO,
          checkSettings: [
            {
              address: {
                ruleSet: "hone",
                check: "outside-import-past-a-boundary#import-or-require",
              },
              values: { confinedOutsideDependencies: ["uuid"] },
            },
          ],
        },
        drops: [],
      },
    });
  });

  it("refuses a selection whose clause has no check", () => {
    const importBoundaries = createClauseAddress("CD-19#import-boundaries");
    assert(importBoundaries.outcome === "ok");
    const clauseChecks: ClauseChecks = createClauseIndex({ entries: [] });

    const mapped = mapSelectionToVersionTwo({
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
        clauseSettings: createMemberClauseIndex({ members: [] }),
        checkEditions: "pinned",
      },
      versionOne: { clauseChecks },
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: [{ kind: "clause-without-check", clause: "CD-19#import-boundaries" }],
    });
  });
});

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
    const addresses = everyOk({
      entries: ["CD-19#import-boundaries", "CD-15#loops", "CD-1#names"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [importBoundaries, loops, names] = addresses.value;

    const confined = mapSelectionToConfinedPackages({
      selection: {
        version: 1,
        ruleSets: [],
        clauses: createMemberClauseIndex({
          members: [{ clause: importBoundaries, choice: { state: "run", mechanism: "walker" } }],
        }),
        exclude: [],
        eslintConfigRoots: [],
        fileExceptionWhyChains: "required",
        reportOutput: "full",
        assessment: { forfeiture: "this-run" },
        clauseSettings: createMemberClauseIndex({
          members: [
            { clause: importBoundaries, values: { confinedPackages: ["uuid", 3] } },
            { clause: loops, values: { confinedPackages: "zod" } },
            { clause: names, values: { confinedPackages: ["eslint"] } },
          ],
        }),
        checkEditions: "pinned",
      },
    });

    expect(confined).toEqual({
      confined: "unreadable",
      clauses: [importBoundaries, loops],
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
