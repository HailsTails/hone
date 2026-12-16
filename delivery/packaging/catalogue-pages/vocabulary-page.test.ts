import { describe, expect, it } from "vitest";

import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createVocabularyPage } from "./vocabulary-page.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install/rules" });

describe("createVocabularyPage", () => {
  it("renders each term with its kind, the names it keeps and its prose, links rebased to the page", () => {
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
      text: "# Vocabulary for TypeScript\n\n## Of\n\n- **Kind:** name ending (Of)\n\nName it with a verb. See [the rule](../rules/x.md).\n\n## Over\n\n- **Kind:** name ending (Over)\n- **Except in:** CarriedOver, HandedOver.\n\n## Via\n\n- **Kind:** plain word (Via), not a name ending\n",
    });
  });

  it("renders the heading alone for a rule set with no terms", () => {
    const page = createVocabularyPage({ path: PATH, terms: [], prose: new Map() });

    expect(page).toEqual({
      path: "rules/typescript/vocabulary.md",
      text: "# Vocabulary for TypeScript\n",
    });
  });
});
