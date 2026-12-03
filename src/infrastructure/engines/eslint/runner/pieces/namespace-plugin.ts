import type { LoadedEslintPlugin } from "./eslint-plugin-schema.ts";

export const mergeNamespacePlugins = (request: {
  readonly plugins: readonly LoadedEslintPlugin[];
}): LoadedEslintPlugin => {
  const [only, ...others] = request.plugins;
  return only !== undefined && others.length === 0
    ? only
    : {
        rules: Object.fromEntries(request.plugins.flatMap(({ rules }) => Object.entries(rules))),
      };
};
