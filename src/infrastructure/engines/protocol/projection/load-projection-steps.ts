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
  createInvalidOutputFailure,
  createRejectedCallFailure,
  mapFailureToFailures,
  type RunnerFailures,
} from "../../../../domain/runner/runner-failure.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { runnerCallSchema } from "../runner-module/runner-module-schema.ts";
import { loadRunnerModule } from "../runner-module/runner-outcome.ts";
import {
  projectionWriteSchema,
  createRunnerCallResultSchema,
} from "../runner-module/runner-result-schema.ts";

const stepsSchema = z.object({
  readPlannedFiles: runnerCallSchema,
  write: runnerCallSchema,
  readNamespacePlugins: runnerCallSchema,
});

const stepsModuleSchema = z.object({
  projectionSteps: z.function({ input: [z.unknown()], output: z.unknown() }),
});

const plannedFilesResult = createRunnerCallResultSchema({
  value: z.array(repoPathSchema).readonly(),
});

const writesResult = createRunnerCallResultSchema({
  value: z.array(projectionWriteSchema).readonly(),
});

const namespacePluginsResult = createRunnerCallResultSchema({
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

const readOutput = <Output>(request: {
  readonly schema: z.ZodType<Output>;
  readonly output: unknown;
}): Result<Output, RunnerFailures> => {
  const read = readDocumentFields({ schema: request.schema, document: request.output });
  return read.outcome === "ok"
    ? read
    : mapFailureToFailures(
        createInvalidOutputFailure({ fault: { kind: "output-refused", fields: read.error } }),
      );
};

const loadSteps = async (request: {
  readonly ports: RunnerModulePorts;
  readonly options: ProjectionStepsOptions;
}): Promise<Result<Steps, RunnerFailures>> => {
  const { modules, installRoot, moduleExtension, path, fileText, fileRemoval } = request.options;
  const loaded = await loadRunnerModule({
    ...request.ports,
    location: { modules, installRoot, moduleExtension, path, mechanism: "eslint" },
    schema: stepsModuleSchema,
  });
  if (loaded.outcome === "failed") {
    return loaded.error.kind === "engine-failed"
      ? { outcome: "failed", error: loaded.error.failures }
      : mapFailureToFailures(createInvalidOutputFailure({ fault: loaded.error.fault }));
  }
  const platform: ProjectionStepsPlatform = { path, fileText, fileRemoval, moduleExtension };
  return readOutput({ schema: stepsSchema, output: loaded.value.projectionSteps(platform) });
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
    const read = readOutput({ schema: request.output, output: returned });
    return read.outcome === "ok" ? read.value : read;
  } catch (thrown) {
    return mapFailureToFailures(createRejectedCallFailure({ thrown }));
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
