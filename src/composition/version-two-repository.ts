import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import { moduleExtensionOf } from "../application/ports/host/module-extension.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import { createBaseStage } from "../application/run/base-stages.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import type { LoadFailure } from "../domain/command-line/load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { Result } from "../domain/result.ts";
import { createArgumentsInvalid } from "../infrastructure/command-line/arguments/argument-problem.ts";
import type { InstallEntry } from "../infrastructure/node/modules/install-layout.ts";
import { mapEntryToInstallRoot } from "../infrastructure/node/modules/install-root.ts";
import type { ToolPorts } from "./tool-ports.ts";
import type { VersionTwoLocations, VersionTwoPorts } from "./version-two-stages.ts";

export type VersionTwoRepositoryPorts = VersionTwoPorts & Pick<ToolPorts, "stagesOver">;

export const repoRootOf = (request: {
  readonly path: PathPort;
  readonly repo: string;
}): Result<AbsolutePath, LoadFailure> => {
  const resolved = request.path.resolve({ path: request.repo });
  return resolved.outcome === "failed"
    ? createArgumentsInvalid({ problem: { kind: "repo-unresolvable", given: request.repo } })
    : resolved;
};

export const createRepositoryLocated = (request: {
  readonly path: PathPort;
  readonly moduleUrl: string;
  readonly repo: string;
  readonly entry: Exclude<InstallEntry, "runner">;
}): Result<RepositoryLocated, LoadFailure> => {
  const repoRoot = repoRootOf(request);
  if (repoRoot.outcome === "failed") {
    return repoRoot;
  }
  const installRoot = mapEntryToInstallRoot({
    path: request.path,
    moduleUrl: request.moduleUrl,
    entry: request.entry,
  });
  return installRoot.outcome === "failed"
    ? installRoot
    : { outcome: "ok", value: { repoRoot: repoRoot.value, installRoot: installRoot.value } };
};

export const mapLocatedToLocations = (request: {
  readonly located: RepositoryLocated;
  readonly moduleUrl: string;
}): VersionTwoLocations => ({
  repoRoot: request.located.repoRoot,
  installRoot: request.located.installRoot,
  moduleExtension: moduleExtensionOf({ moduleUrl: request.moduleUrl }),
});

export const createRepositoryStages = (request: {
  readonly ports: VersionTwoRepositoryPorts;
  readonly moduleUrl: string;
  readonly located: RepositoryLocated;
}): VersionTwoStages => ({
  ...request.ports.stagesOver({
    ports: request.ports,
    locations: mapLocatedToLocations(request),
  }),
  base: createBaseStage({ git: request.ports.gitCommit, repoRoot: request.located.repoRoot }),
});
