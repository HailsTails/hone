import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../application/ports/symptom-catalogue-repository.ts";
import { mapToolCatalogueToEngineChecks } from "../application/run/engines/tool-engine-checks.ts";
import type { Result } from "../domain/result.ts";
import { mapEntryToInstallRoot } from "../infrastructure/node/modules/install-root.ts";
import { mapRunLoadFailureToLines } from "../infrastructure/printed-report/load-failures/load-failure-lines.ts";
import { mapLoadFailureToText } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";
import type { BuildPlugin } from "./build-plugin.ts";

export const createEslintPlugin = async <Plugin>(request: {
  readonly moduleUrl: string;
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly boundCatalogueOf: BoundCatalogueOf;
  readonly modules: ModuleLoaderPort;
  readonly buildPlugin: BuildPlugin<Plugin>;
}): Promise<Result<Plugin, string>> => {
  const installRoot = mapEntryToInstallRoot({
    path: request.path,
    moduleUrl: request.moduleUrl,
    entry: "api",
  });
  if (installRoot.outcome === "failed") {
    return { outcome: "failed", error: mapLoadFailureToText({ failure: installRoot.error }) };
  }
  const checks = mapToolCatalogueToEngineChecks({
    fileText: request.fileText,
    path: request.path,
    installRoot: installRoot.value,
    boundCatalogueOf: request.boundCatalogueOf,
  });
  if (checks.outcome === "failed") {
    return {
      outcome: "failed",
      error: mapRunLoadFailureToLines({ failure: checks.error, upgradeCommand: undefined }).join(
        "\n",
      ),
    };
  }
  const plugin = await request.buildPlugin({
    checks: checks.value,
    installRoot: installRoot.value,
    fileText: request.fileText,
    path: request.path,
    modules: request.modules,
  });
  return plugin.outcome === "failed"
    ? { outcome: "failed", error: mapLoadFailureToText({ failure: plugin.error }) }
    : plugin;
};
