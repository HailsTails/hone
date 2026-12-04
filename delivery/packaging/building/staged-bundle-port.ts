import type { Result } from "../../../src/domain/result.ts";
import type { Bundle } from "./esbuild-bundler-port.ts";

export type StagedBundlePort = {
  readonly bundle: (request: {
    readonly packageRoot: string;
    readonly entryPoints: readonly string[];
    readonly external: readonly string[];
  }) => Promise<Result<Bundle, string>>;
};
