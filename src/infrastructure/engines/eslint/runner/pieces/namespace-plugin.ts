import type { LoadedEslintPlugin } from "./eslint-plugin-schema.ts";
import type { NamespaceRule } from "./namespace-sources.ts";

export const mergeNamespacePlugins = (request: {
  readonly plugins: readonly LoadedEslintPlugin[];
  readonly rules: readonly NamespaceRule[];
}): LoadedEslintPlugin => {
  const [only, ...others] = request.plugins;
  return only !== undefined && others.length === 0
    ? only
    : {
        rules: Object.fromEntries(
          request.rules.flatMap(({ rule, source }) => {
            const selected = request.plugins[source]?.rules[rule];
            return selected === undefined ? [] : [[rule, selected]];
          }),
        ),
      };
};
