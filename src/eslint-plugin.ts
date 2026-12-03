import { mapToolCatalogueToEngineChecks } from "./application/run/engines/tool-engine-checks.ts";
import { TOOL_IDENTITY } from "./domain/rule-set/tool-identity.ts";
import { createBoundCatalogueOf } from "./infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { createInstalledPlugin } from "./infrastructure/engines/eslint/runner/hone-plugin/installed-plugin.ts";
import { defaultEslintToolchainModules } from "./infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createDefaultDirectoryPort } from "./infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "./infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "./infrastructure/node/path-port.ts";

export type HoneNodeVisit = { visit(...nodes: unknown[]): void }["visit"];

export type HoneRuleVisitor = Readonly<Record<string, HoneNodeVisit | undefined>>;

export type HoneRule = { create(context: never): HoneRuleVisitor };

export type HonePlugin = {
  readonly meta: { readonly name: string; readonly version: string };
  readonly rules: Readonly<Record<string, HoneRule>>;
};

const built = await createInstalledPlugin({
  moduleUrl: import.meta.url,
  modules: defaultEslintToolchainModules,
  readChecks: ({ installRoot }) =>
    mapToolCatalogueToEngineChecks({
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      installRoot,
      boundCatalogueOf: createBoundCatalogueOf({ directory: createDefaultDirectoryPort({}) }),
    }),
});

if (built.outcome === "failed") {
  throw new Error(`${TOOL_IDENTITY.packageName}/eslint-plugin cannot be built: ${built.error}`);
}

const plugin: HonePlugin = built.value;

export default plugin;
