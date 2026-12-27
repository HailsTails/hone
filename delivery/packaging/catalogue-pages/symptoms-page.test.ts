import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../../../src/domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../src/domain/rule-set/upgrade/create-clause-address.ts";
import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { symptomsPageOf } from "./symptoms-page.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

const FILE = {
  version: 1,
  principles: [{ name: "one-place-decides", title: "One place decides" }],
  rules: [
    {
      name: "declared-not-asserted",
      title: "Declared, not asserted",
      principle: "one-place-decides",
      standing: "accepted",
    },
  ],
  cases: [
    {
      name: "gives-a-value-its-type",
      title: "Gives a value its type",
      standing: "accepted",
      owes: [{ rule: "declared-not-asserted" }],
    },
    {
      name: "does-one-job",
      title: "Does one job",
      standing: "accepted",
      owes: [{ principle: "one-place-decides" }],
    },
  ],
  recipes: [
    {
      name: "fix-the-declaration",
      title: "Fix the declaration",
      serves: [{ rule: "declared-not-asserted" }],
      standing: "accepted",
      reason: { text: "The declaration is wrong.", standing: "accepted" },
    },
  ],
  recordKinds: [
    {
      name: "authorised-location",
      title: "Authorised location",
      phrase: "an authorised location",
      todaysFormat: "authorised-location",
    },
  ],
  symptoms: [
    {
      name: "claimed-type",
      title: "Claimed type",
      group: "Claimed types",
      seen: "An `as T` cast.",
      mayIndicate: [
        {
          case: "gives-a-value-its-type",
          situation: "in a test",
          quote: "casts hide a problem",
          points: [{ rule: "declared-not-asserted" }, { principle: "one-place-decides" }],
        },
        { case: "does-one-job", points: [{ rule: "declared-not-asserted" }] },
      ],
      breachUsuallySits: "in the declaration",
      seenBy: ["syntax", "types"],
      reports: "seen-to-breach",
      recipes: ["fix-the-declaration"],
      correctUses: [
        { situation: "correct use", kind: "authorised-location", at: "in the adapter" },
      ],
    },
    {
      name: "absence-as-state",
      title: "Absence as state",
      group: "Loose types",
      seen: "A null.",
      mayIndicate: [{ case: "does-one-job", points: [{ principle: "one-place-decides" }] }],
      breachUsuallySits: "in the type",
      seenBy: ["person"],
      recipes: [],
      correctUses: [],
    },
  ],
  namedBans: [],
} satisfies Omit<CatalogueFile, "clauses" | "checks">;

const createFile = (request: { readonly anyCast: ClauseAddress }): CatalogueFile => ({
  ...FILE,
  clauses: [
    {
      clause: request.anyCast,
      sight: { kind: "one-symptom", symptom: "claimed-type" },
    },
  ],
  checks: [
    {
      symptom: "claimed-type",
      name: "cast-to-any",
      clause: request.anyCast,
    },
  ],
});

describe("symptomsPageOf", () => {
  it("renders each symptom under its group with its facts, what it needs today, its checks, recipes and prose, leaving out facts it lacks", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const file = createFile({ anyCast: anyCast.value });

    const symptomsPage = symptomsPageOf({
      file,
      path: PATH,
      prose: new Map([
        [
          "typescript/symptoms/claimed-type.md",
          "- **How it is seen:** syntax. See [the recipe](../recipes/fix-the-declaration.md).",
        ],
      ]),
    });

    expect(symptomsPage).toEqual({
      outcome: "ok",
      value: {
        path: "rules/typescript/symptoms.md",
        text: expect.stringMatching(
          /\n## Claimed types\n\n### Claimed type\n\n- [^\n]*An `as T` cast\.\n- [^\n]*Gives a value its type[^\n]*in a test[^\n]*Declared, not asserted[^\n]*One place decides[^\n]*casts hide a problem[^\n]*Does one job[^\n]*Declared, not asserted[^\n]*\n- [^\n]*in the declaration[^\n]*\n- [^\n]*correct use[^\n]*an authorised location in the adapter[^\n]*\n- [^\n]*syntax[^\n]*types[^\n]*\n- [^\n]*seen[^\n]*breach[^\n]*\n- [^\n]*reuse[^\n]*\n- [^\n]*\[cast-to-any\]\(symptoms\/claimed-type\/cast-to-any\.md\)[^\n]*\n- [^\n]*\[Fix the declaration\]\(recipes\.md#fix-the-declaration\)[^\n]*\n\n- \*\*How it is seen:\*\* syntax\. See \[the recipe\]\(recipes\/fix-the-declaration\.md\)\.\n\n## Loose types\n\n### Absence as state\n\n- [^\n]*A null\.\n- [^\n]*Does one job[^\n]*One place decides[^\n]*\n- [^\n]*in the type[^\n]*\n- [^\n]*person[^\n]*\n- [^\n]*only review[^\n]*\n$/u,
        ),
      },
    });
  });

  it("fails naming a case a symptom may indicate that the cases do not hold", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const file: CatalogueFile = {
      ...createFile({ anyCast: anyCast.value }),
      symptoms: [
        {
          name: "absence-as-state",
          title: "Absence as state",
          group: "Loose types",
          seen: "A null.",
          mayIndicate: [{ case: "unheld-case", points: [{ principle: "one-place-decides" }] }],
          breachUsuallySits: "in the type",
          seenBy: ["person"],
          recipes: [],
          correctUses: [],
        },
      ],
    };

    const symptomsPage = symptomsPageOf({ file, path: PATH, prose: new Map() });

    expect(symptomsPage).toEqual({
      outcome: "failed",
      error: { kind: "entry-missing", listing: "cases", name: "unheld-case" },
    });
  });

  it("fails naming a record kind a correct use names that the record kinds do not hold", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const file: CatalogueFile = {
      ...createFile({ anyCast: anyCast.value }),
      symptoms: [
        {
          name: "absence-as-state",
          title: "Absence as state",
          group: "Loose types",
          seen: "A null.",
          mayIndicate: [],
          breachUsuallySits: "in the type",
          seenBy: ["person"],
          recipes: [],
          correctUses: [{ situation: "correct use", kind: "deviation" }],
        },
      ],
    };

    const symptomsPage = symptomsPageOf({ file, path: PATH, prose: new Map() });

    expect(symptomsPage).toEqual({
      outcome: "failed",
      error: { kind: "entry-missing", listing: "record kinds", name: "deviation" },
    });
  });

  it("lists how the symptom is seen and what a check would need to name its breach, after its reports", () => {
    const anyCast = createClauseAddress("CD-1#any-cast");
    assert(anyCast.outcome === "ok");
    const file: CatalogueFile = {
      ...createFile({ anyCast: anyCast.value }),
      symptoms: [
        {
          name: "absence-as-state",
          title: "Absence as state",
          group: "Loose types",
          seen: "A null.",
          mayIndicate: [],
          breachUsuallySits: "in the type",
          seenBy: ["types"],
          reports: "seen-to-breach",
          recipes: [],
          correctUses: [],
          howItIsSeen: "types to find candidates.",
          breachACheckCouldName: "the field.",
          toNameTheBreach: "the declaring type.",
        },
      ],
    };

    const symptomsPage = symptomsPageOf({ file, path: PATH, prose: new Map() });

    expect(symptomsPage).toEqual({
      outcome: "ok",
      value: {
        path: "rules/typescript/symptoms.md",
        text: expect.stringMatching(
          /\n### Absence as state\n\n- [^\n]*A null\.\n- [^\n]*in the type[^\n]*\n- [^\n]*types[^\n]*\n- [^\n]*seen[^\n]*breach[^\n]*\n- [^\n]*types to find candidates\.\n- [^\n]*the field\.\n- [^\n]*the declaring type\.\n- [^\n]*new[^\n]*\n$/u,
        ),
      },
    });
  });
});
