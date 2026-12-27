import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { ModuleUnloadable } from "../../../domain/runner/runner-module-fault.ts";
import type { ModuleExtension } from "../host/module-extension.ts";
import type { ModuleLoaderPort } from "../host/module-loader-port.ts";
import type { PathPort } from "../host/path-port.ts";

export type RunnerLocation = {
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
  readonly modules: ModuleLoaderPort;
  readonly path: Pick<PathPort, "join">;
  readonly mechanism: EngineId;
};

export type RunnerModuleLoad = Result<
  unknown,
  ModuleUnloadable | Extract<EngineFailure, { readonly kind: "engine-failed" }>
>;

export type RunnerModuleOf = (location: RunnerLocation) => Promise<RunnerModuleLoad>;

export type RunnerInvalid = Extract<EngineFailure, { readonly kind: "engine-invalid" }>;
