import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailures } from "../../../../domain/runner/runner-failure.ts";
import type { InstallRootUnresolvable } from "../../../node/modules/install-root.ts";

export type ToolchainLoad<Loaded> = Promise<Result<Loaded, RunnerFailures>>;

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
    error: [
      {
        kind: "tool-failed",
        detail: `Hone could not resolve its install root from ${url}: ${detail}`,
      },
    ],
  });
};
