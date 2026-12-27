import type { ItemFileText } from "../../../application/ports/upgrade/version-one-team-layout.ts";
import { FACTS_EXTENSION, PAGE_EXTENSION } from "../../content-files/item-folders/item-identity.ts";
import { createFactsText } from "../rule-set-items/facts-text.ts";

export const createItemFileTexts = (request: {
  readonly title: string;
  readonly facts: unknown;
}): readonly ItemFileText[] => [
  { extension: PAGE_EXTENSION, text: `# ${request.title}\n` },
  { extension: FACTS_EXTENSION, text: createFactsText(request) },
];
