import type { VersionOneProjectionFailure } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofWrites } from "../proof-writes/proof-writes.ts";
import { findTeamConfigs } from "../proof/team-config-finder.ts";
import {
  type VersionOneProjectionsOf,
  createVersionOneProjectionsReading,
} from "../proof/version-one-projections-reading.ts";

export type VersionOneProject = () => Promise<
  Result<readonly ProjectionWrite[], VersionOneProjectionFailure>
>;

export type VersionOneProjectionsRequest = {
  readonly project: VersionOneProject;
  readonly writes: () => ProofWrites;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly trackedPaths: readonly RepoPath[];
};

export const createRepositoryVersionOneProjections = (
  request: VersionOneProjectionsRequest,
): VersionOneProjectionsOf =>
  createVersionOneProjectionsReading({
    writes: request.writes,
    project: request.project,
    findTeamConfigs: ({ projections, removed }) =>
      findTeamConfigs({
        repoRoot: request.repoRoot,
        fileText: request.fileText,
        path: request.path,
        trackedPaths: request.trackedPaths,
        projections,
        removed,
      }),
  });
