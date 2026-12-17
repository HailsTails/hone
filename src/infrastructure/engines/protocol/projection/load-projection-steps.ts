import { z } from "zod";

import type {
  NamespacePluginsRequest,
  OffBlocksRequest,
  ProjectionStepsOf,
  ProjectionStepsOptions,
  ProjectionStepsPlatform,
  ProjectionStepsRequest,
} from "../../../../application/ports/engine/projection-steps.ts";
import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import {
  rejectedCall,
  type RunnerFailure,
  runnerInvalidOutput,
} from "../../../../domain/runner/runner-failure.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { runnerCallSchema } from "../runner-module/runner-module-schema.ts";
import {
  projectionWriteSchema,
  runnerResultSchema,
} from "../runner-module/runner-result-schema.ts";

const stepsSchema = z.object({
  readPlannedFiles: runnerCallSchema,
  write: runnerCallSchema,
  readNamespacePlugins: runnerCallSchema,
});

const stepsModuleSchema = z.object({
  projectionSteps: z.function({ input: [z.unknown()], output: stepsSchema }),
});

const plannedFilesResult = runnerResultSchema({ value: z.array(repoPathSchema).readonly() });

const writesResult = runnerResultSchema({ value: z.array(projectionWriteSchema).readonly() });

const namespacePluginsResult = runnerResultSchema({
  value: z
    .array(
      z
        .object({
          namespace: z.string(),
          importName: z.string(),
          imports: z.array(z.string()).readonly(),
          plugin: z.string(),
        })
        .readonly(),
    )
    .readonly(),
});

type Steps = z.output<typeof stepsSchema>;

type RunnerModulePorts = { readonly runnerModuleOf: RunnerModuleOf };

const loadSteps = async (request: {
  readonly ports: RunnerModulePorts;
  readonly options: ProjectionStepsOptions;
}): Promise<Result<Steps, RunnerFailure>> => {
  const { modules, installRoot, moduleExtension, path, fileText, fileRemoval } = request.options;
  const loaded = await request.ports.runnerModuleOf({
    modules,
    installRoot,
    moduleExtension,
    path,
    mechanism: "eslint",
  });
  if (loaded.outcome === "failed") {
    return loaded.error.kind === "module-unloadable"
      ? runnerInvalidOutput({ detail: loaded.error.detail })
      : { outcome: "failed", error: loaded.error };
  }
  const parsed = stepsModuleSchema.safeParse(loaded.value);
  if (!parsed.success) return runnerInvalidOutput({ detail: z.prettifyError(parsed.error) });
  const platform: ProjectionStepsPlatform = { path, fileText, fileRemoval, moduleExtension };
  return { outcome: "ok", value: parsed.data.projectionSteps(platform) };
};

const runStep = async <Value>(request: {
  readonly steps: () => Promise<Result<Steps, RunnerFailure>>;
  readonly step: keyof Steps;
  readonly input: ProjectionStepsRequest | OffBlocksRequest | NamespacePluginsRequest;
  readonly output: z.ZodType<Result<Value, RunnerFailure>>;
}): Promise<Result<Value, RunnerFailure>> => {
  try {
    const loaded = await request.steps();
    if (loaded.outcome === "failed") return loaded;
    const returned = await loaded.value[request.step](request.input);
    const parsed = request.output.safeParse(returned);
    return parsed.success
      ? parsed.data
      : runnerInvalidOutput({ detail: z.prettifyError(parsed.error) });
  } catch (thrown) {
    return rejectedCall({ thrown });
  }
};

export const mapRunnerModuleToProjectionSteps =
  (ports: RunnerModulePorts): ProjectionStepsOf =>
  (options) => {
    let loaded: Promise<Result<Steps, RunnerFailure>> | undefined;
    const steps = () => (loaded ??= loadSteps({ ports, options }));
    return {
      readPlannedFiles: (input) =>
        runStep({ steps, step: "readPlannedFiles", input, output: plannedFilesResult }),
      write: (input) => runStep({ steps, step: "write", input, output: writesResult }),
      readNamespacePlugins: (input) =>
        runStep({ steps, step: "readNamespacePlugins", input, output: namespacePluginsResult }),
    };
  };
