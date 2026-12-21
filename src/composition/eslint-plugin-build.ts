import type { EngineCheck } from "../application/ports/engine/engine-run.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import { mapToolCatalogueToEngineChecks } from "../application/run/engines/tool-engine-checks.ts";
import type { LoadFailure } from "../domain/report/load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { Result } from "../domain/result.ts";
import { mapEntryToInstallRoot } from "../infrastructure/command-line/installation/install-root.ts";
import { createBoundCatalogueOf } from "../infrastructure/content-files/symptom-catalogues/bound-catalogue.ts";
import { runLoadFailureLine } from "../infrastructure/printed-report/load-failures/load-failure-lines.ts";
import { loadFailureText } from "../infrastructure/printed-report/load-failures/load-failure-text.ts";

export type BuildPlugin<Plugin> = (request: {
  readonly checks: readonly EngineCheck[];
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
}) => Promise<Result<Plugin, LoadFailure>>;

export const createEslintPlugin = async <Plugin>(request: {
  readonly moduleUrl: string;
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly modules: ModuleLoaderPort;
  readonly buildPlugin: BuildPlugin<Plugin>;
}): Promise<Result<Plugin, string>> => {
  const installRoot = mapEntryToInstallRoot({
    path: request.path,
    moduleUrl: request.moduleUrl,
    entry: "api",
  });
  if (installRoot.outcome === "failed") {
    return { outcome: "failed", error: loadFailureText({ failure: installRoot.error }) };
  }
  const checks = mapToolCatalogueToEngineChecks({
    fileText: request.fileText,
    path: request.path,
    installRoot: installRoot.value,
    boundCatalogueOf: createBoundCatalogueOf({ directory: request.directory }),
  });
  if (checks.outcome === "failed") {
    return {
      outcome: "failed",
      error: runLoadFailureLine({ failure: checks.error, upgradeCommand: undefined }),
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
    ? { outcome: "failed", error: loadFailureText({ failure: plugin.error }) }
    : plugin;
};
