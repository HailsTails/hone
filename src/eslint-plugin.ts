import { createEslintPlugin } from "./composition/eslint-plugin-build.ts";
import { mapBuiltEditionsToShipped, type ShippedEditions } from "./composition/shipped-editions.ts";
import { TOOL_IDENTITY } from "./domain/rule-set/tool-identity.ts";
import { createBoundCatalogueOf } from "./infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { createPluginAt } from "./infrastructure/engines/eslint/runner/hone-plugin/plugin-build.ts";
import { createDefaultDirectoryPort } from "./infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "./infrastructure/node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "./infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "./infrastructure/node/path-port.ts";
import { mapEslintPluginFailureToText } from "./infrastructure/printed-report/load-failures/eslint-plugin-failure-text.ts";

export type HoneNodeVisit = { visit(...nodes: unknown[]): void }["visit"];

export type HoneRuleVisitor = Readonly<Record<string, HoneNodeVisit | undefined>>;

export type HoneRule = { create(context: never): HoneRuleVisitor };

export type HoneRules = Readonly<Record<string, HoneRule>>;

export type HonePlugin = {
  readonly meta: { readonly name: string; readonly version: string };
  readonly rules: HoneRules;
};

export type HoneEditions = ShippedEditions<HoneRule>;

const built = await createEslintPlugin({
  moduleUrl: import.meta.url,
  path: createDefaultPathPort({}),
  fileText: createDefaultFileTextPort({}),
  boundCatalogueOf: createBoundCatalogueOf({ directory: createDefaultDirectoryPort({}) }),
  modules: createDefaultModuleLoaderPort({}),
  buildPlugin: createPluginAt,
});

if (built.outcome === "failed") {
  throw new Error(`${TOOL_IDENTITY.packageName}/eslint-plugin cannot be built: ${mapEslintPluginFailureToText({ failure: built.error })}`);
}

const { editions: builtEditions, ...builtPlugin } = built.value;

const shipped = mapBuiltEditionsToShipped({ editions: builtEditions });

if (shipped.outcome === "failed") {
  throw new Error(`${TOOL_IDENTITY.packageName}/eslint-plugin cannot be built: ${shipped.error}`);
}

export const editions: HoneEditions = shipped.value;

const plugin: HonePlugin = builtPlugin;

export default plugin;
