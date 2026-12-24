import type { EngineCheck } from "../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { LoadFailure } from "../domain/command-line/load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { Result } from "../domain/result.ts";

export type BuildPlugin<Plugin> = (request: {
  readonly checks: readonly EngineCheck[];
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
}) => Promise<Result<Plugin, LoadFailure>>;
