import { z } from "zod";

import type {
  RunnerInvalid,
  RunnerLocation,
} from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import { checkNativeExceptionSchema } from "../checks/check-wire.ts";
import { runnerModuleAt } from "../runner-module/runner-module-at.ts";
import {
  loadRunnerModule,
  type RunnerFailed,
  runRunnerCall,
} from "../runner-module/runner-outcome.ts";
import { createRunnerCallResultSchema } from "../runner-module/runner-result-schema.ts";
import type {
  LintLandingRequest,
  TypeLanding,
  TypeLandingRequest,
} from "./landing-reading-types.ts";

export type ReadTypeLanding = (request: TypeLandingRequest) => Result<TypeLanding, "unread">;

export type ReadLintLanding = (
  request: LintLandingRequest,
) => Result<readonly CheckNativeException[], "unread">;

export type LandingReaders = {
  readonly loadWalker: (request: {
    readonly bindings: readonly CheckBinding[];
  }) => Promise<Result<ReadTypeLanding, RunnerInvalid | RunnerFailed>>;
  readonly loadEslint: () => Promise<Result<ReadLintLanding, RunnerInvalid | RunnerFailed>>;
};

const UNREAD: Result<never, "unread"> = { outcome: "failed", error: "unread" };

const anyCallSchema = z.function({ input: [z.unknown()], output: z.unknown() });

const walkerModuleSchema = z.object({
  loadLandingDirectives: z.function({ input: [z.unknown()], output: z.promise(z.unknown()) }),
});

const walkerLoadSchema = createRunnerCallResultSchema({ value: anyCallSchema });

const typeLandingSchema = z.object({
  comments: z.array(
    z.object({ text: z.string(), line: z.number().int(), column: z.number().int() }),
  ),
  exceptions: z.array(checkNativeExceptionSchema),
});

const eslintModuleSchema = z.object({ mapLandingToEslintDirectives: anyCallSchema });

const lintLandingSchema = z.union([
  z.object({ outcome: z.literal("ok"), value: z.array(checkNativeExceptionSchema) }),
  z.object({ outcome: z.literal("failed"), error: z.literal("unattributed") }),
]);

type ReadersLocation = Omit<RunnerLocation, "mechanism">;

const loadWalkerReader = async (request: {
  readonly location: RunnerLocation;
  readonly bindings: readonly CheckBinding[];
}): Promise<Result<ReadTypeLanding, RunnerInvalid | RunnerFailed>> => {
  const { location } = request;
  const loaded = await loadRunnerModule({
    runnerModuleOf: runnerModuleAt,
    location,
    schema: walkerModuleSchema,
  });
  if (loaded.outcome === "failed") return loaded;
  const reader = await runRunnerCall({
    mechanism: location.mechanism,
    call: () => loaded.value.loadLandingDirectives({ bindings: request.bindings }),
    schema: walkerLoadSchema,
  });
  if (reader.outcome === "failed") return reader;
  const read = reader.value;
  return {
    outcome: "ok",
    value: (request) => {
      const landing = typeLandingSchema.safeParse(read(request));
      return landing.success ? { outcome: "ok", value: landing.data } : UNREAD;
    },
  };
};

const loadEslintReader = async (
  location: RunnerLocation,
): Promise<Result<ReadLintLanding, RunnerInvalid | RunnerFailed>> => {
  const loaded = await loadRunnerModule({
    runnerModuleOf: runnerModuleAt,
    location,
    schema: eslintModuleSchema,
  });
  if (loaded.outcome === "failed") return loaded;
  const read = loaded.value.mapLandingToEslintDirectives;
  return {
    outcome: "ok",
    value: (request) => {
      const landing = lintLandingSchema.safeParse(read(request));
      return landing.success && landing.data.outcome === "ok"
        ? { outcome: "ok", value: landing.data.value }
        : UNREAD;
    },
  };
};

export const createLandingReaders = (location: ReadersLocation): LandingReaders => ({
  loadWalker: ({ bindings }) =>
    loadWalkerReader({ location: { ...location, mechanism: "walker" }, bindings }),
  loadEslint: () => loadEslintReader({ ...location, mechanism: "eslint" }),
});
