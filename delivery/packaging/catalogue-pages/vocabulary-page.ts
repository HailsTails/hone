import type { TermItem } from "../../../src/domain/language-layer/authored-item-types.ts";
import {
  blocksOf,
  type CataloguePage,
  type ItemPathPort,
  type ItemProse,
  itemPaths,
  pageOf,
  proseAt,
} from "./catalogue-page.ts";

const PAGE = "typescript/vocabulary.md";

export type PagedTerm = {
  readonly name: string;
  readonly title: string;
  readonly facts: TermItem;
};

const mapTermToFactLines = (facts: TermItem): string => {
  switch (facts.kind) {
    case "name-ending": {
      const kept = facts.notEndingIn ?? [];
      return [
        `- **Kind:** name ending (${facts.word})`,
        kept.length === 0 ? "" : `- **Except in:** ${kept.join(", ")}.`,
      ]
        .filter((line) => line.length > 0)
        .join("\n");
    }
    case "plain-word":
      return `- **Kind:** plain word (${facts.word}), not a name ending`;
  }
};

export const createVocabularyPage = (request: {
  readonly terms: readonly PagedTerm[];
  readonly prose: ItemProse;
  readonly path: ItemPathPort;
}): CataloguePage =>
  pageOf({
    path: `rules/${PAGE}`,
    blocks: [
      "# Vocabulary for TypeScript",
      ...request.terms.map((term) =>
        blocksOf({
          blocks: [
            `## ${term.title}`,
            mapTermToFactLines(term.facts),
            proseAt({
              path: request.path,
              prose: request.prose,
              itemPath: itemPaths.term(term),
              pagePath: PAGE,
            }),
          ],
        }),
      ),
    ],
  });
