import type { Result } from "../../../domain/result.ts";
import type { ModuleUnloadable } from "../../../domain/runner/runner-module-fault.ts";

export type ModuleLoad = Result<unknown, ModuleUnloadable>;

export type ModuleLoaderPort = {
  readonly load: (request: { readonly path: string }) => Promise<ModuleLoad>;
};
