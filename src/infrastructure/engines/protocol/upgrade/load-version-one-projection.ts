import { z } from "zod";

import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ProjectionRequest } from "../../../../application/ports/engine/runner-module.ts";
import type {
  VersionOneProjectionFile,
  VersionOneProjectionPlatform,
  VersionOneProjectionPortOf,
} from "../../../../application/ports/upgrade/version-one-projection-port.ts";
import type { Result } from "../../../../domain/result.ts";
import {
  rejectedCall,
  type RunnerFailure,
  runnerInvalidOutput,
} from "../../../../domain/runner/runner-failure.ts";
import { clauseAddressObjectSchema } from "../../../discipline-exceptions-folder/clause-address.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { runnerCallSchema } from "../runner-module/runner-module-schema.ts";
import {
  projectionWriteSchema,
  runnerResultSchema,
} from "../runner-module/runner-result-schema.ts";

const projectionMethodsSchema = z.object({
  inspect: runnerCallSchema,
  prepare: runnerCallSchema,
  mapImportsToVersionTwo: runnerCallSchema,
});

const projectionModuleSchema = z.object({
  versionOneProjectionOver: z.function({
    input: [z.unknown()],
    output: projectionMethodsSchema,
  }),
});

const inspectionResult = z.discriminatedUnion(
  "outcome",
  runnerResultSchema({
    value: z.object({
      files: z.array(repoPathSchema).readonly(),
      clauseRuleIds: z
        .array(z.object({ clause: clauseAddressObjectSchema, ruleId: z.string() }))
        .readonly(),
    }),
  }).options,
);

const preparationResult = runnerResultSchema({ value: z.array(projectionWriteSchema).readonly() });

const mappedImportsResult = z.discriminatedUnion(
  "outcome",
  runnerResultSchema({
    value: z.object({ text: z.string(), droppedNamespaces: z.array(z.string()).readonly() }),
  }).options,
);

type Methods = z.output<typeof projectionMethodsSchema>;

type RunnerModulePorts = { readonly runnerModuleOf: RunnerModuleOf };

const loadProjectionMethods = async (request: {
  readonly ports: RunnerModulePorts;
  readonly options: Parameters<VersionOneProjectionPortOf>[0];
}): Promise<Result<Methods, RunnerFailure>> => {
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
  const parsed = projectionModuleSchema.safeParse(loaded.value);
  if (!parsed.success) return runnerInvalidOutput({ detail: z.prettifyError(parsed.error) });
  const platform: VersionOneProjectionPlatform = { path, fileText, fileRemoval, moduleExtension };
  return { outcome: "ok", value: parsed.data.versionOneProjectionOver(platform) };
};

const projectionCall = async <Value>(request: {
  readonly methods: () => Promise<Result<Methods, RunnerFailure>>;
  readonly method: keyof Methods;
  readonly input: ProjectionRequest | VersionOneProjectionFile;
  readonly output: z.ZodType<Result<Value, RunnerFailure>>;
}): Promise<Result<Value, RunnerFailure>> => {
  try {
    const loaded = await request.methods();
    if (loaded.outcome === "failed") return loaded;
    const returned = await loaded.value[request.method](request.input);
    const parsed = request.output.safeParse(returned);
    return parsed.success
      ? parsed.data
      : runnerInvalidOutput({ detail: z.prettifyError(parsed.error) });
  } catch (thrown) {
    return rejectedCall({ thrown });
  }
};

export const versionOneProjectionPortOver =
  (ports: RunnerModulePorts): VersionOneProjectionPortOf =>
  (options) => {
    let loaded: Promise<Result<Methods, RunnerFailure>> | undefined;
    const methods = () => (loaded ??= loadProjectionMethods({ ports, options }));
    return {
      inspect: (input) =>
        projectionCall({ methods, method: "inspect", input, output: inspectionResult }),
      prepare: (input) =>
        projectionCall({ methods, method: "prepare", input, output: preparationResult }),
      mapImportsToVersionTwo: (input) =>
        projectionCall({
          methods,
          method: "mapImportsToVersionTwo",
          input,
          output: mappedImportsResult,
        }),
    };
  };
