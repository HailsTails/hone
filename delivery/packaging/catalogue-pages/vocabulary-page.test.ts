import { describe, expect, it } from "vitest";

import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createVocabularyPage } from "./vocabulary-page.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

describe("createVocabularyPage", () => {
  it("puts each term under its own heading, in order, with its word, the names it keeps and its prose, links rebased to the page", () => {
    const page = createVocabularyPage({
      path: PATH,
      terms: [
        { name: "of", title: "Of", facts: { kind: "name-ending", word: "Of" } },
        {
          name: "over",
          title: "Over",
          facts: { kind: "name-ending", word: "Over", notEndingIn: ["CarriedOver", "HandedOver"] },
        },
        { name: "via", title: "Via", facts: { kind: "plain-word", word: "Via" } },
      ],
      prose: new Map([
        ["typescript/vocabulary/of.md", "Name it with a verb. See [the rule](../../rules/x.md)."],
      ]),
    });

    expect(page).toEqual({
      path: "rules/typescript/vocabulary.md",
      text: expect.stringMatching(
        /^# [^\n]+\n\n## Of\n\n[^\n]*\bOf\b[^\n]*\n\nName it with a verb\. See \[the rule\]\(\.\.\/rules\/x\.md\)\.\n\n## Over\n\n[^\n]*\bOver\b[^\n]*\n[^\n]*\bCarriedOver, HandedOver\b[^\n]*\n\n## Via\n\n[^\n]*\bVia\b[^\n]*\n$/,
      ),
    });
  });

  it("writes the page heading alone for a rule set with no terms", () => {
    const page = createVocabularyPage({ path: PATH, terms: [], prose: new Map() });

    expect(page).toEqual({
      path: "rules/typescript/vocabulary.md",
      text: expect.stringMatching(/^# [^\n]+\n$/),
    });
  });
});
