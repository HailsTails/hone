import { createHeldRules } from "../../../protocol/namespace-plugin/namespace-rules.ts";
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
        rules: createHeldRules({
          selected: Object.fromEntries(
            request.rules.map(({ rule, source }) => [rule, request.plugins[source]?.rules[rule]]),
          ),
        }),
      };
};
