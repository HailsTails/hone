import {
  mapThrownToFound,
  NOT_INSTALLED,
} from "../../../protocol/toolchain/toolchain-requirement.ts";
import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";

const PLUGIN_PACKAGE = "@typescript-eslint/eslint-plugin";

const NO_RULES: ReusedRulesPlugin = { rules: {} };

export const readTypescriptEslintRules = (request: {
  readonly load: () => Promise<{ readonly default: ReusedRulesPlugin }>;
}): Promise<ReusedRulesPlugin> =>
  request.load().then(
    (plugin) => ({ rules: plugin.default.rules }),
    (thrown: unknown) =>
      mapThrownToFound({ thrown, packageName: PLUGIN_PACKAGE }) === NOT_INSTALLED
        ? NO_RULES
        : Promise.reject(thrown),
  );

export const reusedTypescriptEslintRules: ReusedRulesPlugin = await readTypescriptEslintRules({
  load: () => import("@typescript-eslint/eslint-plugin"),
});
