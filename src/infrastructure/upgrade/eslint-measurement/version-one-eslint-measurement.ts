import type { NamedEngineFailure } from "../../../application/ports/engine/engine-port.ts";
import type { MeasureVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import type { Result } from "../../../domain/result.ts";
import type { RunNamedConfiguration } from "../../engines/protocol/checks/load-named-configuration-run.ts";

export const createVersionOneEslintMeasurement =
  (options: {
    readonly loadNamedConfigurationRun: () => Promise<
      Result<RunNamedConfiguration, NamedEngineFailure>
    >;
  }): MeasureVersionOneProjection =>
  async ({ run, projection }) => {
    const runNamedConfiguration = await options.loadNamedConfigurationRun();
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
