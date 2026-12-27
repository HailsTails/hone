import { assert, describe, expect, it, vi } from "vitest";

import type { EngineBindingsRepository } from "../../../src/application/ports/engine-bindings-repository.ts";
import { createMemberClauseIndex } from "../../../src/domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../src/domain/rule-set/upgrade/create-clause-address.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createCataloguePages } from "./catalogue-pages.ts";
import type { VersionOneSightsPort } from "./version-one-sights-port.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

const NAMES = {
  path: "src/infrastructure/upgrade/version-one-names/version-one-names.json",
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

const NO_SIGHTS: VersionOneSightsPort = {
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

const ITEM_PAGES = [
  {
    path: "rules/principles.md",
    text: expect.stringMatching(
      /\n## One place decides\n\n- \*\*Must hold:\*\* One decision, one unit\.\n/u,
    ),
  },
  { path: "rules/rules.md", text: expect.stringMatching(/^# [^\n]+\n$/u) },
  {
    path: "rules/cases.md",
    text: expect.stringMatching(
      /\n## One place decides\n[^#]*\n\| Does one job \| One place decides \|/u,
    ),
  },
  { path: "rules/typescript/recipes.md", text: expect.stringMatching(/^# [^\n]+\n$/u) },
  {
    path: "rules/typescript/symptoms.md",
    text: expect.stringMatching(
      /\n## World\n\n### Ambient randomness\n.*\[random-call\]\(symptoms\/ambient-randomness\/random-call\.md\)/su,
    ),
  },
];

describe("createCataloguePages", () => {
  it("renders the six pages from the item files under rules and the version 1 names", () => {
    const readme = { path: "rules/README.md", text: "# Rules\n\nNo item.\n" };
    const outsideRules = { path: "docs/principles/elsewhere.md", text: "Not an item." };

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [NAMES, readme, PRINCIPLE_PAGE, PRINCIPLE_FACTS, outsideRules],
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: [
        {
          path: "rules/principles.md",
          text: expect.stringMatching(
            /\n## One place decides\n\n- \*\*Must hold:\*\* One decision, one unit\.\n/u,
          ),
        },
        { path: "rules/rules.md", text: expect.stringMatching(/^# [^\n]+\n$/u) },
        { path: "rules/cases.md", text: expect.stringMatching(/^# [^\n]+\n$/u) },
        { path: "rules/typescript/recipes.md", text: expect.stringMatching(/^# [^\n]+\n$/u) },
        { path: "rules/typescript/symptoms.md", text: expect.stringMatching(/^# [^\n]+\n$/u) },
        { path: "rules/typescript/checks.md", text: expect.stringMatching(/^# [^\n]+\n$/u) },
      ],
    });
  });

  it("lists on the checks page the engines the bindings give each check read from the items", () => {
    const pages = createCataloguePages({
      path: PATH,
      versionOneSights: NO_SIGHTS,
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
        ...ITEM_PAGES,
        {
          path: "rules/typescript/checks.md",
          text: expect.stringMatching(/\n### random-call\n\n- [^\n]*`walker`[^\n]*\n$/u),
        },
      ],
    });
  });

  it("fails naming the piece when the engine bindings cannot be read", () => {
    const pages = createCataloguePages({
      path: PATH,
      versionOneSights: NO_SIGHTS,
      engineBindings: {
        read: () => ({
          outcome: "failed",
          error: {
            kind: "file-malformed",
            path: "/package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json",
            detail: { kind: "unconverted", text: "ambient-randomness#random-call: no anchor" },
          },
        }),
      },
      files: [NAMES, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "catalogue-unloaded",
        failure: {
          kind: "file-malformed",
          path: "/package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json",
          detail: { kind: "unconverted", text: "ambient-randomness#random-call: no anchor" },
        },
      },
    });
  });

  it("lists on the checks page the forms the pieces give each check, reading the pieces with the version 1 names", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const read = vi.fn<VersionOneSightsPort["read"]>().mockReturnValue({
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
      .fn<VersionOneSightsPort["readCheckForms"]>()
      .mockReturnValue({ outcome: "ok", value: ["a-math-call"] });
    const names = {
      path: NAMES.path,
      text: '{ "version": 1, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": "piece-forms", "checks": ["ambient-randomness#random-call"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
    };
    const namedClauses = createMemberClauseIndex({
      members: [
        {
          kind: "mechanical",
          clause: testBody.value,
          checks: [{ name: "random-call", symptom: { name: "ambient-randomness" } }],
          anchor: { kind: "file" },
        },
      ],
    });

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: { read, readCheckForms },
      files: [names, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: [
        ...ITEM_PAGES,
        {
          path: "rules/typescript/checks.md",
          text: expect.stringMatching(/\n### random-call\n\n- [^\n]*`a-math-call`[^\n]*\n$/u),
        },
      ],
    });
    expect(read).toHaveBeenCalledExactlyOnceWith({
      names: {
        clauses: [],
        claimsPieceForms: [testBody.value],
        namedClauses,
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
      .fn<VersionOneSightsPort["readCheckForms"]>()
      .mockReturnValue({ outcome: "ok", value: ["a-math-call"] });

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: { read: () => ({ outcome: "ok", value: [] }), readCheckForms },
      files: [NAMES, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: [
        ...ITEM_PAGES,
        {
          path: "rules/typescript/checks.md",
          text: expect.stringMatching(/\n### random-call\n\n- [^\n]*`a-math-call`[^\n]*\n$/u),
        },
      ],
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
      versionOneSights: {
        read: () => ({ outcome: "ok", value: [] }),
        readCheckForms: () => ({
          outcome: "failed",
          error: {
            kind: "file-malformed",
            path: "/package/piece.json",
            detail: { kind: "unconverted", text: "no anchor" },
          },
        }),
      },
      files: [NAMES, ...ITEM_FILES],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "catalogue-unloaded",
        failure: {
          kind: "file-malformed",
          path: "/package/piece.json",
          detail: { kind: "unconverted", text: "no anchor" },
        },
      },
    });
  });

  it("fails naming the piece when the version 1 sights cannot be read", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: {
        read: () => ({
          outcome: "failed",
          error: {
            kind: "file-malformed",
            path: "/package/piece.json",
            detail: { kind: "unconverted", text: "no anchor" },
          },
        }),
        readCheckForms: () => ({ outcome: "ok", value: [] }),
      },
      files: [NAMES, PRINCIPLE_PAGE, PRINCIPLE_FACTS],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "catalogue-unloaded",
        failure: {
          kind: "file-malformed",
          path: "/package/piece.json",
          detail: { kind: "unconverted", text: "no anchor" },
        },
      },
    });
  });

  it("fails naming the version 1 names and the clause they list twice", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [
        {
          path: "src/infrastructure/upgrade/version-one-names/version-one-names.json",
          text: '{ "version": 1, "clauses": [{ "clause": "CD-1#first", "sight": { "kind": "outside-the-cases" }, "checks": [] }, { "clause": "CD-1#first", "sight": { "kind": "outside-the-cases" }, "checks": [] }], "recordKinds": {} }',
        },
        PRINCIPLE_PAGE,
        PRINCIPLE_FACTS,
      ],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "catalogue-unloaded",
        failure: {
          kind: "file-malformed",
          path: "src/infrastructure/upgrade/version-one-names/version-one-names.json",
          detail: {
            kind: "version-one-names",
            faults: [
              {
                kind: "clause-listed-twice",
                clause: { ruleSet: "hone", discipline: "CD-1", clause: "first" },
              },
            ],
          },
        },
      },
    });
  });

  it("fails naming the version 1 names when they are not JSON", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [
        { path: "src/infrastructure/upgrade/version-one-names/version-one-names.json", text: "{" },
        PRINCIPLE_PAGE,
        PRINCIPLE_FACTS,
      ],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "catalogue-unloaded",
        failure: {
          kind: "file-malformed",
          path: "src/infrastructure/upgrade/version-one-names/version-one-names.json",
          detail: {
            kind: "parser-text",
            parser: "json",
            text: expect.any(String),
          },
        },
      },
    });
  });

  it("fails when the version 1 names are not among the files", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [PRINCIPLE_PAGE, PRINCIPLE_FACTS],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "source-missing",
        path: "src/infrastructure/upgrade/version-one-names/version-one-names.json",
      },
    });
  });

  it("fails naming the check the version 1 names give that no item holds", () => {
    const names = {
      path: NAMES.path,
      text: '{ "version": 1, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": "piece-forms", "checks": ["ambient-randomness#unheld-check"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
    };

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [names, PRINCIPLE_PAGE, PRINCIPLE_FACTS],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "item-file-refused",
        path: "rules/",
        detail: {
          kind: "item",
          fault: { kind: "check-unheld", check: "ambient-randomness#unheld-check" },
        },
      },
    });
  });

  it("fails naming the page when an item has no facts file beside it", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [NAMES, PRINCIPLE_PAGE],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "item-file-refused",
        path: "rules/principles/one-place-decides.md",
        detail: {
          kind: "item",
          fault: { kind: "facts-file-missing", facts: "one-place-decides.json" },
        },
      },
    });
  });

  it("reads the item files in code-unit order, so it names an upper-case facts file before a lower-case one", () => {
    const alphaFacts = { path: "rules/principles/alpha.json", text: "{}" };
    const zetaFacts = { path: "rules/principles/Zeta.json", text: "{}" };

    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [NAMES, alphaFacts, zetaFacts],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "item-file-refused",
        path: "rules/principles/Zeta.json",
        detail: { kind: "item", fault: { kind: "page-missing", page: "Zeta.md" } },
      },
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
      versionOneSights: NO_SIGHTS,
      files: [NAMES, page],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: { kind: "facts-in-page", path: "rules/principles/one-place-decides.md" },
    });
  });

  it("fails naming the facts file when it has no page beside it", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [NAMES, PRINCIPLE_FACTS],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "item-file-refused",
        path: "rules/principles/one-place-decides.json",
        detail: { kind: "item", fault: { kind: "page-missing", page: "one-place-decides.md" } },
      },
    });
  });

  it("fails naming the rules folder when an example's recipe is not among the items", () => {
    const pages = createCataloguePages({
      path: PATH,
      engineBindings: NO_ENGINES,
      versionOneSights: NO_SIGHTS,
      files: [
        NAMES,
        { path: "rules/typescript/recipes/gone/a-let.md", text: "# A let\n" },
        {
          path: "rules/typescript/recipes/gone/a-let.json",
          text: '{ "answers": [{ "check": "rebinding#test-body", "form": "a-let" }] }',
        },
      ],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "item-file-refused",
        path: "rules/",
        detail: {
          kind: "item",
          fault: { kind: "recipe-unheld", recipe: "gone", example: "a-let" },
        },
      },
    });
  });
});
