import { createCombinedRules } from "../../../protocol/namespace-plugin/namespace-rules.ts";
import type { LoadedEslintPlugin } from "./eslint-plugin-schema.ts";
import { createNamespaceComposition, type NamespaceRule } from "./namespace-sources.ts";

export const mergeNamespacePlugins = (request: {
  readonly plugins: readonly LoadedEslintPlugin[];
  readonly rules: readonly NamespaceRule[];
}): LoadedEslintPlugin => {
  const composition = createNamespaceComposition({
    sources: request.plugins,
    rules: request.rules,
  });
  switch (composition.kind) {
    case "module":
      return composition.source;
    case "combined":
      return {
        rules: createCombinedRules({
          plugins: composition.sources,
          selected: composition.selected,
        }),
      };
  }
};
