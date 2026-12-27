import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailures } from "../../../../domain/runner/runner-failure.ts";
import type { InstallRootUnresolvable } from "../../../node/modules/install-root.ts";
import { mapInstallRootCauseToText } from "../../../printed-report/load-failures/install-root-cause-text.ts";

export type ToolchainLoad<Loaded> = Promise<Result<Loaded, RunnerFailures>>;

export const mapRootResolutionToToolchainLoad = <Loaded>(request: {
  readonly installRoot: Result<AbsolutePath, InstallRootUnresolvable>;
  readonly load: (installRoot: AbsolutePath) => ToolchainLoad<Loaded>;
}): ToolchainLoad<Loaded> => {
  if (request.installRoot.outcome === "ok") {
    return request.load(request.installRoot.value);
  }
  const { url, cause } = request.installRoot.error;
  return Promise.resolve({
    outcome: "failed",
    error: [
      {
        kind: "tool-failed",
        detail: {
          kind: "unconverted",
          text: `Hone could not resolve its install root from ${url}: ${mapInstallRootCauseToText({ cause })}`,
        },
      },
    ],
  });
};
