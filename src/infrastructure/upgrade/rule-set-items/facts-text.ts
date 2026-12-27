const FACTS_INDENT = 2;

export const createFactsText = (request: { readonly facts: unknown }): string =>
  `${JSON.stringify(request.facts, null, FACTS_INDENT)}\n`;
