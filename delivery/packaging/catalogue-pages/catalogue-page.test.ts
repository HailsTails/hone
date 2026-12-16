import { describe, expect, it } from "vitest";

import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import {
  anchorOf,
  blocksOf,
  everyRendered,
  factLines,
  itemPaths,
  namedEntryOf,
  pageOf,
  pointedTitleOf,
  principleOfPointed,
  proseAt,
  rebasedProse,
} from "./catalogue-page.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

const FILE: CatalogueFile = {
  version: 1,
  principles: [{ name: "one-place-decides", title: "One place decides" }],
  rules: [
    {
      name: "doer-or-orchestrator",
      title: "Doer or orchestrator",
      principle: "one-place-decides",
      standing: "accepted",
    },
  ],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

describe("anchorOf", () => {
  it("lower-cases the title, drops punctuation and joins words with hyphens", () => {
    const anchor = anchorOf({ title: "Fix the declaration, not the value" });

    expect(anchor).toBe("fix-the-declaration-not-the-value");
  });

  it("keeps hyphens already in the title", () => {
    const anchor = anchorOf({ title: "Seen-to-breach reports" });

    expect(anchor).toBe("seen-to-breach-reports");
  });
});

describe("itemPaths", () => {
  it("places a principle in principles", () => {
    const itemPath = itemPaths.principle({ name: "one-place-decides" });

    expect(itemPath).toBe("principles/one-place-decides.md");
  });

  it("places a rule in rules", () => {
    const itemPath = itemPaths.rule({ name: "doer-or-orchestrator" });

    expect(itemPath).toBe("rules/doer-or-orchestrator.md");
  });

  it("places a case in cases", () => {
    const itemPath = itemPaths.case({ name: "does-one-job" });

    expect(itemPath).toBe("cases/does-one-job.md");
  });

  it("places a recipe in typescript/recipes", () => {
    const itemPath = itemPaths.recipe({ name: "composition-root" });

    expect(itemPath).toBe("typescript/recipes/composition-root.md");
  });

  it("places a symptom in typescript/symptoms", () => {
    const itemPath = itemPaths.symptom({ name: "claimed-type" });

    expect(itemPath).toBe("typescript/symptoms/claimed-type.md");
  });

  it("places a check in its symptom's folder", () => {
    const itemPath = itemPaths.check({ symptom: "claimed-type", name: "cast-to-any" });

    expect(itemPath).toBe("typescript/symptoms/claimed-type/cast-to-any.md");
  });

  it("places a term in typescript/vocabulary", () => {
    const itemPath = itemPaths.term({ name: "over" });

    expect(itemPath).toBe("typescript/vocabulary/over.md");
  });
});

describe("rebasedProse", () => {
  it("points a link from a symptom to a recipe from the symptoms page instead", () => {
    const prose = rebasedProse({
      path: PATH,
      prose: "See [one](../recipes/one.md#method).",
      itemPath: "typescript/symptoms/claimed-type.md",
      pagePath: "typescript/symptoms.md",
    });

    expect(prose).toBe("See [one](recipes/one.md#method).");
  });

  it("points a link from a principle to a rule from the principles page instead", () => {
    const prose = rebasedProse({
      path: PATH,
      prose: "[rule](../rules/doer.md)",
      itemPath: "principles/one-place-decides.md",
      pagePath: "principles.md",
    });

    expect(prose).toBe("[rule](rules/doer.md)");
  });

  it("climbs out of the page's folder when the target lies outside it", () => {
    const prose = rebasedProse({
      path: PATH,
      prose: "[rule](../../../rules/doer.md)",
      itemPath: "typescript/symptoms/claimed-type/cast-to-any.md",
      pagePath: "typescript/checks.md",
    });

    expect(prose).toBe("[rule](../rules/doer.md)");
  });

  it("keeps the climb of a link that leaves the rules folder", () => {
    const prose = rebasedProse({
      path: PATH,
      prose: "[doc](../../docs/adopting.md)",
      itemPath: "cases/does-one-job.md",
      pagePath: "typescript/symptoms.md",
    });

    expect(prose).toBe("[doc](../../docs/adopting.md)");
  });

  it("drops a step that stays in the same folder", () => {
    const prose = rebasedProse({
      path: PATH,
      prose: "[sibling](./other.md)",
      itemPath: "rules/doer.md",
      pagePath: "rules.md",
    });

    expect(prose).toBe("[sibling](rules/other.md)");
  });

  it("leaves a link to an outside address unchanged", () => {
    const prose = rebasedProse({
      path: PATH,
      prose: "[site](https://example.com/a)",
      itemPath: "rules/doer.md",
      pagePath: "rules.md",
    });

    expect(prose).toBe("[site](https://example.com/a)");
  });

  it("leaves a link to an anchor on the same page unchanged", () => {
    const prose = rebasedProse({
      path: PATH,
      prose: "[above](#doer)",
      itemPath: "rules/doer.md",
      pagePath: "rules.md",
    });

    expect(prose).toBe("[above](#doer)");
  });
});

describe("proseAt", () => {
  it("gives the item's prose rebased to the page", () => {
    const prose = proseAt({
      path: PATH,
      prose: new Map([["rules/doer.md", "[case](../cases/does-one-job.md)"]]),
      itemPath: "rules/doer.md",
      pagePath: "rules.md",
    });

    expect(prose).toBe("[case](cases/does-one-job.md)");
  });

  it("gives no prose for an item that has none", () => {
    const prose = proseAt({
      path: PATH,
      prose: new Map(),
      itemPath: "rules/doer.md",
      pagePath: "rules.md",
    });

    expect(prose).toBe("");
  });
});

describe("blocksOf", () => {
  it("separates the blocks by a blank line, leaving out empty ones", () => {
    const blocks = blocksOf({ blocks: ["# Title", "", "Body"] });

    expect(blocks).toBe("# Title\n\nBody");
  });
});

describe("factLines", () => {
  it("lists each fact the labels name that the facts hold, in the labels' order, leaving out the rest", () => {
    const lines = factLines({
      facts: { misses: "casts in strings.", flagsBeyondTheSymptom: "`as const`." },
      labels: [
        { key: "flagsBeyondTheSymptom", label: "Flags beyond the symptom" },
        { key: "misses", label: "Misses" },
        { key: "settingsTracedTo", label: "Settings traced to" },
      ],
    });

    expect(lines).toBe(
      "- **Flags beyond the symptom:** `as const`.\n- **Misses:** casts in strings.",
    );
  });
});

describe("pageOf", () => {
  it("joins the blocks and ends the text with a newline", () => {
    const page = pageOf({ path: "rules/rules.md", blocks: ["# Rules", "", "Body"] });

    expect(page).toEqual({
      path: "rules/rules.md",
      text: "# Rules\n\nBody\n",
    });
  });
});

describe("pointedTitleOf", () => {
  it("gives a pointed rule's title", () => {
    const pointedTitle = pointedTitleOf({ file: FILE, point: { rule: "doer-or-orchestrator" } });

    expect(pointedTitle).toEqual({
      outcome: "ok",
      value: "Doer or orchestrator",
    });
  });

  it("gives a pointed principle's title", () => {
    const pointedTitle = pointedTitleOf({ file: FILE, point: { principle: "one-place-decides" } });

    expect(pointedTitle).toEqual({
      outcome: "ok",
      value: "One place decides",
    });
  });

  it("fails naming a pointed rule the file does not hold", () => {
    const pointedTitle = pointedTitleOf({ file: FILE, point: { rule: "unheld-rule" } });

    expect(pointedTitle).toEqual({
      outcome: "failed",
      error: "the rules hold no unheld-rule",
    });
  });

  it("fails naming a pointed principle the file does not hold", () => {
    const pointedTitle = pointedTitleOf({ file: FILE, point: { principle: "unheld-principle" } });

    expect(pointedTitle).toEqual({
      outcome: "failed",
      error: "the principles hold no unheld-principle",
    });
  });
});

describe("principleOfPointed", () => {
  it("gives the principle a pointed rule sits under", () => {
    const principle = principleOfPointed({ file: FILE, point: { rule: "doer-or-orchestrator" } });

    expect(principle).toEqual({
      outcome: "ok",
      value: "one-place-decides",
    });
  });

  it("gives a pointed principle itself", () => {
    const principle = principleOfPointed({ file: FILE, point: { principle: "one-place-decides" } });

    expect(principle).toEqual({
      outcome: "ok",
      value: "one-place-decides",
    });
  });

  it("fails naming a pointed rule the file does not hold", () => {
    const principle = principleOfPointed({ file: FILE, point: { rule: "unheld-rule" } });

    expect(principle).toEqual({
      outcome: "failed",
      error: "the rules hold no unheld-rule",
    });
  });
});

describe("namedEntryOf", () => {
  it("gives the entry of that name", () => {
    const namedEntry = namedEntryOf({
      entries: FILE.principles,
      name: "one-place-decides",
      listing: "principles",
    });

    expect(namedEntry).toEqual({
      outcome: "ok",
      value: { name: "one-place-decides", title: "One place decides" },
    });
  });

  it("fails naming the listing and the name it does not hold", () => {
    const namedEntry = namedEntryOf({
      entries: FILE.principles,
      name: "unheld",
      listing: "principles",
    });

    expect(namedEntry).toEqual({ outcome: "failed", error: "the principles hold no unheld" });
  });
});

describe("everyRendered", () => {
  it("gives every entry rendered, in order", () => {
    const rendered = everyRendered({
      entries: ["doer-or-orchestrator"],
      render: (name) => pointedTitleOf({ file: FILE, point: { rule: name } }),
    });

    expect(rendered).toEqual({ outcome: "ok", value: ["Doer or orchestrator"] });
  });

  it("fails with the first entry that cannot be rendered", () => {
    const rendered = everyRendered({
      entries: ["unheld-rule", "other-unheld-rule"],
      render: (name) => pointedTitleOf({ file: FILE, point: { rule: name } }),
    });

    expect(rendered).toEqual({ outcome: "failed", error: "the rules hold no unheld-rule" });
  });
});
