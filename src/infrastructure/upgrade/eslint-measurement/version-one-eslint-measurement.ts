import type { NamedEngineFailure } from "../../../application/ports/engine/engine-port.ts";
import type { MeasureVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import type { Result } from "../../../domain/result.ts";
import type { RunNamedConfiguration } from "../../engines/protocol/checks/load-named-configuration-run.ts";

type LoadedRun = Promise<Result<RunNamedConfiguration, NamedEngineFailure>>;

const LOADED = "loaded";

const loadOnce = (request: {
  readonly held: Map<typeof LOADED, LoadedRun>;
  readonly load: () => LoadedRun;
}): LoadedRun => {
  const earlier = request.held.get(LOADED);
  if (earlier !== undefined) {
    return earlier;
  }
  const loading = request.load();
  request.held.set(LOADED, loading);
  return loading;
};

export const createVersionOneEslintMeasurement = (options: {
  readonly loadNamedConfigurationRun: () => LoadedRun;
}): MeasureVersionOneProjection => {
  const held = new Map<typeof LOADED, LoadedRun>();
  return async ({ run, projection }) => {
    const runNamedConfiguration = await loadOnce({
      held,
      load: options.loadNamedConfigurationRun,
    });
    if (runNamedConfiguration.outcome === "failed") return runNamedConfiguration;
    return runNamedConfiguration.value({
      run: { ...run, bindings: run.bindings.filter(({ engine }) => engine === "eslint") },
      names: {
        settingsFile: projection.settingsFile,
        configuration: projection.projectionFile,
        ruleIds: projection.rules,
        packageFiles: projection.packageFiles,
      },
    });
  };
};
