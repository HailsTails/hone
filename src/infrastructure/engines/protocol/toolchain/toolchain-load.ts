import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { InstallRootUnresolvable } from "../../../command-line/installation/install-root.ts";

export type ToolchainLoad<Loaded> = Promise<Result<Loaded, RunnerFailure>>;

export const mapRootResolutionToToolchainLoad = <Loaded>(request: {
  readonly installRoot: Result<AbsolutePath, InstallRootUnresolvable>;
  readonly load: (installRoot: AbsolutePath) => ToolchainLoad<Loaded>;
}): ToolchainLoad<Loaded> => {
  if (request.installRoot.outcome === "ok") {
    return request.load(request.installRoot.value);
  }
  const { url, detail } = request.installRoot.error;
  return Promise.resolve({
    outcome: "failed",
    error: {
      kind: "tool-failed",
      detail: `Hone could not resolve its install root from ${url}: ${detail}`,
    },
  });
};
