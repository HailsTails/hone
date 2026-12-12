import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../../../src/domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../src/domain/rule-set/create-clause-address.ts";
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
        text: '# Symptoms in TypeScript\n\n## Claimed types\n\n### Claimed type\n\n- **Seen:** An `as T` cast.\n- **May indicate:** Gives a value its type: in a test → Declared, not asserted, One place decides ("casts hide a problem"); Does one job → Declared, not asserted.\n- **Breach usually sits:** in the declaration.\n- **Covered by a record:** correct use: an authorised location in the adapter.\n- **Seen by:** syntax, types.\n- **Reports:** seen → breach.\n- **Check today:** reuse.\n- **Checks:** [cast-to-any](symptoms/claimed-type/cast-to-any.md).\n- **Recipes:** [Fix the declaration](recipes.md#fix-the-declaration).\n\n- **How it is seen:** syntax. See [the recipe](recipes/fix-the-declaration.md).\n\n## Loose types\n\n### Absence as state\n\n- **Seen:** A null.\n- **May indicate:** Does one job → One place decides.\n- **Breach usually sits:** in the type.\n- **Seen by:** person.\n- **Check today:** only review.\n',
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
      error: "the cases hold no unheld-case",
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
      error: "the record kinds hold no deviation",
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
        text: "# Symptoms in TypeScript\n\n## Loose types\n\n### Absence as state\n\n- **Seen:** A null.\n- **Breach usually sits:** in the type.\n- **Seen by:** types.\n- **Reports:** seen → breach.\n- **How it is seen:** types to find candidates.\n- **The breach a check could name:** the field.\n- **To name the breach, a check needs:** the declaring type.\n- **Check today:** new.\n",
      },
    });
  });
});
