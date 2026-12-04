import { moduleExtensionOf } from "./application/ports/host/module-extension.ts";
import { createEslintPlugin } from "./composition/eslint-plugin-build.ts";
import { TOOL_IDENTITY } from "./domain/rule-set/tool-identity.ts";
import { createPluginAt } from "./infrastructure/engines/eslint/runner/hone-plugin/plugin-build.ts";
import { defaultEslintToolchainPeers } from "./infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "./infrastructure/engines/eslint/runner/toolchain/reused-rule-sources.ts";
import { createDefaultDirectoryPort } from "./infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "./infrastructure/node/file-system/file-text-port.ts";
import { installFormOf } from "./infrastructure/node/modules/install-layout.ts";
import { createDefaultModuleLoaderPort } from "./infrastructure/node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "./infrastructure/node/path-port.ts";

export type HoneNodeVisit = { visit(...nodes: unknown[]): void }["visit"];

export type HoneRuleVisitor = Readonly<Record<string, HoneNodeVisit | undefined>>;

export type HoneRule = { create(context: never): HoneRuleVisitor };

export type HonePlugin = {
  readonly meta: { readonly name: string; readonly version: string };
  readonly rules: Readonly<Record<string, HoneRule>>;
};

const built = await createEslintPlugin({
  moduleUrl: import.meta.url,
  path: createDefaultPathPort({}),
  fileText: createDefaultFileTextPort({}),
  directory: createDefaultDirectoryPort({}),
  modules: createDefaultModuleLoaderPort({}),
  buildPlugin: (request) =>
    createPluginAt({
      ...request,
      reusedRuleSources: createReusedRuleSourcesPort(
        defaultEslintToolchainPeers({
          installRoot: request.installRoot,
          installForm: installFormOf({
            moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
          }),
        }),
      ),
    }),
});

if (built.outcome === "failed") {
  throw new Error(`${TOOL_IDENTITY.packageName}/eslint-plugin cannot be built: ${built.error}`);
}

const plugin: HonePlugin = built.value;

export default plugin;
