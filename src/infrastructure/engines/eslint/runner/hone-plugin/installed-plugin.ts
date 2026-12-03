import { moduleExtensionOf } from "../../../../../application/ports/host/module-extension.ts";
import type { RunLoadFailure } from "../../../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { installRootOfApiEntry } from "../../../../command-line/installation/install-root.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { installFormOf } from "../../../../node/modules/install-layout.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import { createDefaultPackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { runLoadFailureLine } from "../../../../printed-report/load-failures/load-failure-lines.ts";
import { loadFailureText } from "../../../../printed-report/load-failures/load-failure-text.ts";
import { reusedRuleSourceSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import { readReusedRuleSources, type ReusedRuleModules } from "../toolchain/reused-rule-sources.ts";
import type { PluginCheck } from "./check-rule-id.ts";
import type { ChecksPlugin } from "./checks-plugin.ts";
import { createPluginAt } from "./plugin-build.ts";

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

export type ReadPluginChecks = (request: {
  readonly installRoot: AbsolutePath;
}) => Result<readonly PluginCheck[], RunLoadFailure>;

const createPluginAtInstallRoot = async (request: {
  readonly installRoot: AbsolutePath;
  readonly moduleUrl: string;
  readonly modules: ReusedRuleModules;
  readonly readChecks: ReadPluginChecks;
}): Promise<Result<ChecksPlugin, string>> => {
  const reused = await readReusedRuleSources({
    location: createDefaultPackageLocationPort({
      installRoot: request.installRoot,
      installForm: installFormOf({
        moduleExtension: moduleExtensionOf({ moduleUrl: request.moduleUrl }),
      }),
    }),
    eslintRules: await request.modules.eslintRules(),
    typescriptEslintPlugin: request.modules.typescriptEslintPlugin,
    sources: reusedRuleSourceSchema.options,
  });
  if (reused.outcome === "failed") {
    return {
      outcome: "failed",
      error: runLoadFailureLine({
        failure: {
          kind: "engine-failed",
          engine: { named: "mechanism", mechanism: "eslint" },
          failure: reused.error,
        },
        upgradeCommand: undefined,
      }),
    };
  }
  const checks = request.readChecks({ installRoot: request.installRoot });
  return checks.outcome === "failed"
    ? {
        outcome: "failed",
        error: runLoadFailureLine({ failure: checks.error, upgradeCommand: undefined }),
      }
    : createPluginAt({
        checks: checks.value,
        installRoot: request.installRoot,
        fileText,
        path,
        modules: createDefaultModuleLoaderPort({}),
        reusedRules: reused.value.rules,
      });
};

export const createInstalledPlugin = (request: {
  readonly moduleUrl: string;
  readonly modules: ReusedRuleModules;
  readonly readChecks: ReadPluginChecks;
}): Promise<Result<ChecksPlugin, string>> => {
  const installRoot = installRootOfApiEntry({ path, moduleUrl: request.moduleUrl });
  return installRoot.outcome === "failed"
    ? Promise.resolve({ outcome: "failed", error: loadFailureText({ failure: installRoot.error }) })
    : createPluginAtInstallRoot({ ...request, installRoot: installRoot.value });
};
