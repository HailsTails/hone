import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import {
  createVocabulary,
  mapRuleSetsToVocabularyChain,
  mapVocabularyToParts,
} from "./vocabulary.ts";

describe("createVocabulary", () => {
  it("gives each name ending of the chain, with the names kept from it, none kept when it names none", () => {
    const vocabulary = createVocabulary({
      chain: [
        [
          { name: "of", kind: "name-ending", word: "Of" },
          { name: "over", kind: "name-ending", word: "Over", notEndingIn: ["CarriedOver"] },
        ],
      ],
    });

    expect(vocabulary).toEqual({
      nameEndings: [
        { word: "Of", notEndingIn: [] },
        { word: "Over", notEndingIn: ["CarriedOver"] },
      ],
    });
  });

  it("lets a later rule set's term replace the earlier term of its name, and add its own", () => {
    const vocabulary = createVocabulary({
      chain: [
        [
          { name: "of", kind: "name-ending", word: "Of" },
          { name: "over", kind: "name-ending", word: "Over" },
        ],
        [
          { name: "over", kind: "plain-word", word: "Over" },
          { name: "via", kind: "name-ending", word: "Via" },
        ],
      ],
    });

    expect(vocabulary).toEqual({
      nameEndings: [
        { word: "Of", notEndingIn: [] },
        { word: "Via", notEndingIn: [] },
      ],
    });
  });

  it("lets a later rule set keep names from an earlier ending by restating it", () => {
    const vocabulary = createVocabulary({
      chain: [
        [{ name: "at", kind: "name-ending", word: "At" }],
        [{ name: "at", kind: "name-ending", word: "At", notEndingIn: ["LookAt"] }],
      ],
    });

    expect(vocabulary).toEqual({ nameEndings: [{ word: "At", notEndingIn: ["LookAt"] }] });
  });

  it("holds no ending for a chain with no terms", () => {
    const vocabulary = createVocabulary({ chain: [[], []] });

    expect(vocabulary).toEqual({ nameEndings: [] });
  });
});

describe("mapVocabularyToParts", () => {
  it("gives the parts a check reads, and nothing for a check that reads none", () => {
    const vocabulary = { nameEndings: [{ word: "Of", notEndingIn: [] }] };

    const read = mapVocabularyToParts({ vocabulary, parts: ["nameEndings"] });
    const unread = mapVocabularyToParts({ vocabulary, parts: [] });

    expect({ read, unread }).toEqual({
      read: { nameEndings: [{ word: "Of", notEndingIn: [] }] },
      unread: {},
    });
  });
});

describe("mapRuleSetsToVocabularyChain", () => {
  it("puts Hone's rule set first, then each team's in the order given, wherever Hone's was listed", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const beta = createRuleSetName("beta");
    assert(beta.outcome === "ok");

    const chain = mapRuleSetsToVocabularyChain({
      ruleSets: [{ name: acme.value }, "hone", { name: beta.value }],
    });

    expect(chain).toEqual(["hone", { name: "acme" }, { name: "beta" }]);
  });

  it("holds Hone's rule set alone when no rule set is listed", () => {
    const chain = mapRuleSetsToVocabularyChain({ ruleSets: [] });

    expect(chain).toEqual(["hone"]);
  });
});
