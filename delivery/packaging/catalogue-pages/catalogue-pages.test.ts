import { assert, describe, expect, it, vi } from "vitest";

import type { EngineBindingsRepository } from "../../../src/application/ports/engine-bindings-repository.ts";
import { createClauseAddress } from "../../../src/domain/rule-set/create-clause-address.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { CatalogueClausesPort } from "./catalogue-clauses-port.ts";
import { createCataloguePages } from "./catalogue-pages.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

const NAMES = {
  path: "src/infrastructure/disciplines-file/version-one-names.json",
  text: '{ "version": 1, "clauses": [], "recordKinds": {} }',
};

const PRINCIPLE_PAGE = {
  path: "rules/principles/one-place-decides.md",
  text: "# One place decides\n\n- **Must hold:** One decision, one unit.\n",
};

const PRINCIPLE_FACTS = {
  path: "rules/principles/one-place-decides.json",
  text: "{}",
};

const NO_ENGINES: EngineBindingsRepository = { read: () => ({ outcome: "ok", value: new Map() }) };

const NO_CLAUSES: CatalogueClausesPort = {
  read: () => ({ outcome: "ok", value: [] }),
  readCheckForms: () => ({ outcome: "ok", value: [] }),
};

const CASE_PAGE = {
  path: "rules/cases/does-one-job.md",
  text: "# Does one job\n",
};

const CASE_FACTS = {
  path: "rules/cases/does-one-job.json",
  text: '{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }',
};

const SYMPTOM_PAGE = {
  path: "rules/typescript/symptoms/ambient-randomness.md",
  text: "# Ambient randomness\n",
};

const SYMPTOM_FACTS = {
  path: "rules/typescript/symptoms/ambient-randomness.json",
  text: '{ "group": "World", "seen": "A call.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }',
};

const CHECK_PAGE = {
  path: "rules/typescript/symptoms/ambient-randomness/random-call.md",
  text: "# random-call\n",
};

const CHECK_FACTS = {
  path: "rules/typescript/symptoms/ambient-randomness/random-call.json",
  text: "{}",
};

const ITEM_FILES = [
  PRINCIPLE_PAGE,
  PRINCIPLE_FACTS,
  CASE_PAGE,
  CASE_FACTS,
  SYMPTOM_PAGE,
  SYMPTOM_FACTS,
  CHECK_PAGE,
  CHECK_FACTS,
];

describe("createCataloguePages", () => {
  it("renders the seven pages from the item files under rules and the version 1 names", () => {
    const readme = { path: "rules/README.md", text: "# Rules\n\nNo item.\n" };
    const outsideRules = { path: "docs/principles/elsewhere.md", text: "Not an item." };

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: NO_CLAUSES,
      files: [
        NAMES,
        readme,
        PRINCIPLE_PAGE,
        PRINCIPLE_FACTS,
        {
          path: "rules/typescript/vocabulary/over.md",
          text: "# Over\n\nA callable name does not end in Over. See [the rule](../../rules/name-says-the-job.md).\n",
        },
        {
          path: "rules/typescript/vocabulary/over.json",
          text: '{ "kind": "name-ending", "word": "Over", "notEndingIn": ["CarriedOver"] }',
        },
        outsideRules,
      ],
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: [
        {
          path: "rules/principles.md",
          text: "# Principles\n\n## One place decides\n\n- **Must hold:** One decision, one unit.\n\n- **Rules under it:** none. The principle decides.\n",
        },
        { path: "rules/rules.md", text: "# Rules\n" },
        { path: "rules/cases.md", text: "# Cases\n" },
        { path: "rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" },
        { path: "rules/typescript/symptoms.md", text: "# Symptoms in TypeScript\n" },
        { path: "rules/typescript/checks.md", text: "# Checks in TypeScript\n" },
        {
          path: "rules/typescript/vocabulary.md",
          text: "# Vocabulary for TypeScript\n\n## Over\n\n- **Kind:** name ending (Over)\n- **Except in:** CarriedOver.\n\nA callable name does not end in Over. See [the rule](../rules/name-says-the-job.md).\n",
        },
      ],
    });
  });

  it("lists on the checks page the engines the bindings give each check read from the items", () => {
    const pages = createCataloguePages({
      path: PATH,
      clauses: NO_CLAUSES,
      engineBindings: {
        read: () => ({
          outcome: "ok",
          value: new Map([["ambient-randomness#random-call", [{ name: "walker" }]]]),
        }),
      },
      files: [NAMES, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: [
        {
          path: "rules/principles.md",
          text: "# Principles\n\n## One place decides\n\n- **Must hold:** One decision, one unit.\n\n- **Rules under it:** none. The principle decides.\n",
        },
        { path: "rules/rules.md", text: "# Rules\n" },
        {
          path: "rules/cases.md",
          text: "# Cases\n\n## One place decides\n\n| Case | Owes | What to do |\n|---|---|---|\n| Does one job | One place decides |  |\n",
        },
        { path: "rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" },
        {
          path: "rules/typescript/symptoms.md",
          text: "# Symptoms in TypeScript\n\n## World\n\n### Ambient randomness\n\n- **Seen:** A call.\n- **May indicate:** Does one job → One place decides.\n- **Breach usually sits:** in the unit.\n- **Seen by:** syntax.\n- **Check today:** reuse.\n- **Checks:** [random-call](symptoms/ambient-randomness/random-call.md).\n",
        },
        {
          path: "rules/typescript/checks.md",
          text: "# Checks in TypeScript\n\n## Ambient randomness\n\n### random-call\n\n- **Engines:** `walker`\n",
        },
        { path: "rules/typescript/vocabulary.md", text: "# Vocabulary for TypeScript\n" },
      ],
    });
  });

  it("fails naming the piece when the engine bindings cannot be read", () => {
    const pages = createCataloguePages({
      path: PATH,
      clauses: NO_CLAUSES,
      engineBindings: {
        read: () => ({
          outcome: "failed",
          error: {
            kind: "file-malformed",
            path: "/package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json",
            detail: "ambient-randomness#random-call: no anchor",
          },
        }),
      },
      files: [NAMES, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error:
        "load failure: file-malformed /package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json ambient-randomness#random-call: no anchor\n",
    });
  });

  it("lists on the checks page the forms the pieces give each check, reading the pieces with the version 1 names", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const read = vi.fn<CatalogueClausesPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: [
        {
          clause: testBody.value,
          sight: {
            kind: "symptom-by-form",
            forms: [{ form: "a-math-call", symptom: "ambient-randomness" }],
          },
        },
      ],
    });
    const readCheckForms = vi
      .fn<CatalogueClausesPort["readCheckForms"]>()
      .mockReturnValue({ outcome: "ok", value: ["a-math-call"] });
    const names = {
      path: NAMES.path,
      text: '{ "version": 1, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": "piece-forms", "checks": ["ambient-randomness#random-call"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
    };

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: { read, readCheckForms },
      files: [names, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: [
        {
          path: "rules/principles.md",
          text: "# Principles\n\n## One place decides\n\n- **Must hold:** One decision, one unit.\n\n- **Rules under it:** none. The principle decides.\n",
        },
        { path: "rules/rules.md", text: "# Rules\n" },
        {
          path: "rules/cases.md",
          text: "# Cases\n\n## One place decides\n\n| Case | Owes | What to do |\n|---|---|---|\n| Does one job | One place decides |  |\n",
        },
        { path: "rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" },
        {
          path: "rules/typescript/symptoms.md",
          text: "# Symptoms in TypeScript\n\n## World\n\n### Ambient randomness\n\n- **Seen:** A call.\n- **May indicate:** Does one job → One place decides.\n- **Breach usually sits:** in the unit.\n- **Seen by:** syntax.\n- **Check today:** reuse.\n- **Checks:** [random-call](symptoms/ambient-randomness/random-call.md).\n",
        },
        {
          path: "rules/typescript/checks.md",
          text: "# Checks in TypeScript\n\n## Ambient randomness\n\n### random-call\n\n- **Forms:** `a-math-call`\n",
        },
        { path: "rules/typescript/vocabulary.md", text: "# Vocabulary for TypeScript\n" },
      ],
    });
    expect(read).toHaveBeenCalledExactlyOnceWith({
      names: {
        clauses: [],
        claimsPieceForms: [testBody.value],
        namedClauses: [
          {
            kind: "mechanical",
            clause: testBody.value,
            checks: [{ name: "random-call", symptom: { name: "ambient-randomness" } }],
            anchor: { kind: "file" },
          },
        ],
        clauseOfCheck: new Map([["ambient-randomness#random-call", testBody.value]]),
        formatsOfToday: {},
      },
    });
    expect(readCheckForms).toHaveBeenCalledExactlyOnceWith({
      symptom: "ambient-randomness",
      check: "random-call",
    });
  });

  it("lists on the checks page the forms a piece gives a check that no version 1 clause holds", () => {
    const readCheckForms = vi
      .fn<CatalogueClausesPort["readCheckForms"]>()
      .mockReturnValue({ outcome: "ok", value: ["a-math-call"] });

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: { read: () => ({ outcome: "ok", value: [] }), readCheckForms },
      files: [NAMES, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: expect.arrayContaining([
        {
          path: "rules/typescript/checks.md",
          text: "# Checks in TypeScript\n\n## Ambient randomness\n\n### random-call\n\n- **Forms:** `a-math-call`\n",
        },
      ]),
    });
    expect(readCheckForms).toHaveBeenCalledExactlyOnceWith({
      symptom: "ambient-randomness",
      check: "random-call",
    });
  });

  it("fails naming the piece when a check's forms cannot be read", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: {
        read: () => ({ outcome: "ok", value: [] }),
        readCheckForms: () => ({
          outcome: "failed",
          error: { kind: "file-malformed", path: "/package/piece.json", detail: "no anchor" },
        }),
      },
      files: [NAMES, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: "load failure: file-malformed /package/piece.json no anchor\n",
    });
  });

  it("fails naming the piece when the clauses cannot be read", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: {
        read: () => ({
          outcome: "failed",
          error: { kind: "file-malformed", path: "/package/piece.json", detail: "no anchor" },
        }),
        readCheckForms: () => ({ outcome: "ok", value: [] }),
      },
      files: [NAMES, PRINCIPLE_PAGE, PRINCIPLE_FACTS],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: "load failure: file-malformed /package/piece.json no anchor\n",
    });
  });

  it("fails when the version 1 names are not among the files", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: NO_CLAUSES,
      files: [PRINCIPLE_PAGE, PRINCIPLE_FACTS],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: "src/infrastructure/disciplines-file/version-one-names.json is not among the files",
    });
  });

  it("fails naming the page when an item has no facts file beside it", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: NO_CLAUSES,
      files: [NAMES, PRINCIPLE_PAGE],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error:
        "rules/principles/one-place-decides.md has no one-place-decides.json beside it to hold its facts",
    });
  });

  it("fails naming the page when it still holds its facts as a fenced json block", () => {
    const page = {
      path: "rules/principles/one-place-decides.md",
      text: "# One place decides\n\n```json\n{}\n```\n",
    };

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: NO_CLAUSES,
      files: [NAMES, page],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error:
        "rules/principles/one-place-decides.md holds its facts in a fenced json block; move them into the .json file beside it",
    });
  });

  it("fails naming the facts file when it has no page beside it", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      clauses: NO_CLAUSES,
      files: [NAMES, PRINCIPLE_FACTS],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error:
        "rules/principles/one-place-decides.json has no one-place-decides.md beside it to hold its title and prose",
    });
  });
});
