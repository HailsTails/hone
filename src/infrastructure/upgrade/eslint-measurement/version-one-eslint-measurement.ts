import type { NamedEngineFailure } from "../../../application/ports/engine/engine-port.ts";
import type { MeasureVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import { createHeldRead } from "../../../domain/held-read.ts";
import type { Result } from "../../../domain/result.ts";
import type { RunNamedConfiguration } from "../../engines/protocol/checks/load-named-configuration-run.ts";

type LoadedRun = Promise<Result<RunNamedConfiguration, NamedEngineFailure>>;

export const createVersionOneEslintMeasurement = (options: {
  readonly loadNamedConfigurationRun: () => LoadedRun;
}): MeasureVersionOneProjection => {
  const loadNamedConfigurationRun = createHeldRead({ read: options.loadNamedConfigurationRun });
  return async ({ run, projection }) => {
    const runNamedConfiguration = await loadNamedConfigurationRun();
    if (runNamedConfiguration.outcome === "failed") return runNamedConfiguration;
    return runNamedConfiguration.value({
      run: { ...run, judged: run.judged.filter(({ binding }) => binding.engine === "eslint") },
      names: {
        settingsFile: projection.settingsFile,
        configuration: projection.projectionFile,
        ruleIds: projection.rules,
        packageFiles: projection.packageFiles,
      },
    });
  };
};
