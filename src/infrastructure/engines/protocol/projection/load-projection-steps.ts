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
  mapFailureToFailures,
  rejectedCall,
  type RunnerFailures,
  createInvalidOutputFailure,
} from "../../../../domain/runner/runner-failure.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { runnerCallSchema } from "../runner-module/runner-module-schema.ts";
import {
  projectionWriteSchema,
  runnerCallResultSchema,
} from "../runner-module/runner-result-schema.ts";

const stepsSchema = z.object({
  readPlannedFiles: runnerCallSchema,
  write: runnerCallSchema,
  readNamespacePlugins: runnerCallSchema,
});

const stepsModuleSchema = z.object({
  projectionSteps: z.function({ input: [z.unknown()], output: stepsSchema }),
});

const plannedFilesResult = runnerCallResultSchema({ value: z.array(repoPathSchema).readonly() });

const writesResult = runnerCallResultSchema({ value: z.array(projectionWriteSchema).readonly() });

const namespacePluginsResult = runnerCallResultSchema({
  value: z
    .array(
      z
        .object({
          namespace: z.string(),
          importName: z.string(),
          imports: z.array(z.string()).readonly(),
          plugin: z.string(),
          rules: z.array(z.string()).readonly(),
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
}): Promise<Result<Steps, RunnerFailures>> => {
  const { modules, installRoot, moduleExtension, path, fileText, fileRemoval } = request.options;
  const loaded = await request.ports.runnerModuleOf({
    modules,
    installRoot,
    moduleExtension,
    path,
    mechanism: "eslint",
  });
  if (loaded.outcome === "failed") {
    return loaded.error.kind === "runner-failed"
      ? { outcome: "failed", error: loaded.error.failures }
      : mapFailureToFailures(createInvalidOutputFailure({ detail: loaded.error.detail }));
  }
  const parsed = stepsModuleSchema.safeParse(loaded.value);
  if (!parsed.success) {
    return mapFailureToFailures(
      createInvalidOutputFailure({ detail: z.prettifyError(parsed.error) }),
    );
  }
  const platform: ProjectionStepsPlatform = { path, fileText, fileRemoval, moduleExtension };
  return { outcome: "ok", value: parsed.data.projectionSteps(platform) };
};

const runStep = async <Value>(request: {
  readonly steps: () => Promise<Result<Steps, RunnerFailures>>;
  readonly step: keyof Steps;
  readonly input: ProjectionStepsRequest | OffBlocksRequest | NamespacePluginsRequest;
  readonly output: z.ZodType<Result<Value, RunnerFailures>>;
}): Promise<Result<Value, RunnerFailures>> => {
  try {
    const loaded = await request.steps();
    if (loaded.outcome === "failed") return loaded;
    const returned = await loaded.value[request.step](request.input);
    const parsed = request.output.safeParse(returned);
    return parsed.success
      ? parsed.data
      : mapFailureToFailures(createInvalidOutputFailure({ detail: z.prettifyError(parsed.error) }));
  } catch (thrown) {
    return mapFailureToFailures(rejectedCall({ thrown }));
  }
};

export const mapRunnerModuleToProjectionSteps =
  (ports: RunnerModulePorts): ProjectionStepsOf =>
  (options) => {
    let loaded: Promise<Result<Steps, RunnerFailures>> | undefined;
    const steps = () => (loaded ??= loadSteps({ ports, options }));
    return {
      readPlannedFiles: (input) =>
        runStep({ steps, step: "readPlannedFiles", input, output: plannedFilesResult }),
      write: (input) => runStep({ steps, step: "write", input, output: writesResult }),
      readNamespacePlugins: (input) =>
        runStep({ steps, step: "readNamespacePlugins", input, output: namespacePluginsResult }),
    };
  };
