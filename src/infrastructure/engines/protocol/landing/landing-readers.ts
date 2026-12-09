import { z } from "zod";

import type { EngineCheck } from "../../../../application/ports/engine/engine-run.ts";
import type { ModuleExtension } from "../../../../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import { runnerModuleSegmentsOf } from "../../../node/modules/install-layout.ts";
import { checkNativeExceptionSchema } from "../checks/check-wire.ts";
import { runnerResultSchema } from "../runner-module/runner-result-schema.ts";

export type LandingComment = {
  readonly text: string;
  readonly line: number;
  readonly column: number;
};

export type ReadTypeLanding = (request: {
  readonly file: RepoPath;
  readonly text: string;
  readonly bindings: readonly CheckBinding[];
}) => Result<
  {
    readonly comments: readonly LandingComment[];
    readonly exceptions: readonly CheckNativeException[];
  },
  "unread"
>;

export type ReadLintLanding = (request: {
  readonly file: RepoPath;
  readonly comments: readonly LandingComment[];
  readonly bindings: readonly CheckBinding[];
  readonly checks: readonly EngineCheck[];
}) => Result<readonly CheckNativeException[], "unread">;

export type LandingReaders = {
  readonly loadWalker: () => Promise<Result<ReadTypeLanding, "unread">>;
  readonly loadEslint: () => Promise<Result<ReadLintLanding, "unread">>;
};

const UNREAD: Result<never, "unread"> = { outcome: "failed", error: "unread" };

const anyCallSchema = z.function({ input: [z.unknown()], output: z.unknown() });

const walkerModuleSchema = z.object({
  loadLandingDirectives: z.function({ input: [], output: z.promise(z.unknown()) }),
});

const walkerLoadSchema = runnerResultSchema({ value: anyCallSchema });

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

type ReadersLocation = {
  readonly modules: ModuleLoaderPort;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
};

const loadRunnerModule = async (
  request: ReadersLocation & { readonly mechanism: EngineId },
): Promise<Result<unknown, "unread">> => {
  const loaded = await request.modules
    .load({ path: request.path.join({ segments: runnerModuleSegmentsOf(request) }) })
    .catch(() => UNREAD);
  return loaded.outcome === "failed" ? UNREAD : loaded;
};

const loadWalkerReader = async (
  location: ReadersLocation,
): Promise<Result<ReadTypeLanding, "unread">> => {
  const loaded = await loadRunnerModule({ ...location, mechanism: "walker" });
  if (loaded.outcome === "failed") return loaded;
  const module = walkerModuleSchema.safeParse(loaded.value);
  if (!module.success) return UNREAD;
  const reader = walkerLoadSchema.safeParse(
    await module.data.loadLandingDirectives().catch(() => UNREAD),
  );
  if (!reader.success || reader.data.outcome === "failed") return UNREAD;
  const read = reader.data.value;
  return {
    outcome: "ok",
    value: (request) => {
      const landing = typeLandingSchema.safeParse(read(request));
      return landing.success ? { outcome: "ok", value: landing.data } : UNREAD;
    },
  };
};

const loadEslintReader = async (
  location: ReadersLocation,
): Promise<Result<ReadLintLanding, "unread">> => {
  const loaded = await loadRunnerModule({ ...location, mechanism: "eslint" });
  if (loaded.outcome === "failed") return loaded;
  const module = eslintModuleSchema.safeParse(loaded.value);
  if (!module.success) return UNREAD;
  const read = module.data.mapLandingToEslintDirectives;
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
  loadWalker: () => loadWalkerReader(location),
  loadEslint: () => loadEslintReader(location),
});
