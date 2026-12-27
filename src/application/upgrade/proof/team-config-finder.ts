import { gatheredOutcomes, listedOutcome } from "../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { TeamConfigRefusal } from "../../ports/upgrade/plan-refusal.ts";
import { projectionImportingOf } from "../writing/config-import-rewrite.ts";
import { mapFileToFolder } from "./file-folder.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";

export type VersionOneProjection = {
  readonly projection: RepoPath;
  readonly teamConfigs: readonly PlannedRepoFile[];
};

export type TeamConfigsRequest = {
  readonly repoRoot: AbsolutePath;
  readonly fileText: Pick<FileTextPort, "read">;
  readonly path: Pick<PathPort, "join">;
  readonly trackedPaths: readonly RepoPath[];
  readonly projections: readonly RepoPath[];
  readonly removed: readonly RepoPath[];
};

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

const ESLINT_CONFIG_FILE = /(?:^|\/)eslint\.config\.[cm]?[jt]s$/;

const IN_NODE_MODULES = /(?:^|\/)node_modules\//;

const listCandidates = (
  request: Pick<TeamConfigsRequest, "trackedPaths" | "projections" | "removed">,
): readonly RepoPath[] =>
  request.trackedPaths.filter(
    (file) =>
      SCRIPT_FILE.test(file) &&
      !IN_NODE_MODULES.test(file) &&
      !request.projections.includes(file) &&
      !request.removed.includes(file),
  );

const readCandidate = (
  request: TeamConfigsRequest & { readonly file: RepoPath },
): Result<PlannedRepoFile, TeamConfigRefusal> => {
  const read = request.fileText.read({
    path: request.path.join({ segments: [request.repoRoot, request.file] }),
  });
  return read.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "config-candidate-unreadable",
          file: request.file,
          detail: read.error.detail,
        },
      }
    : { outcome: "ok", value: { file: request.file, text: read.value } };
};

const listImporters = (request: {
  readonly candidates: readonly PlannedRepoFile[];
  readonly projection: RepoPath;
}): readonly PlannedRepoFile[] =>
  request.candidates.filter(
    (candidate) =>
      projectionImportingOf({
        file: candidate.file,
        text: candidate.text,
        versionOneProjection: request.projection,
      }) === "imports",
  );

const findConfigInFolder = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly projection: RepoPath;
}): RepoPath | undefined => {
  const folder = mapFileToFolder({ file: request.projection });
  return request.trackedPaths.find(
    (file) => ESLINT_CONFIG_FILE.test(file) && mapFileToFolder({ file }) === folder,
  );
};

const findTeamConfig = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly candidates: readonly PlannedRepoFile[];
  readonly projection: RepoPath;
}): Result<VersionOneProjection, TeamConfigRefusal> => {
  const { projection } = request;
  const teamConfigs = listImporters(request);
  return teamConfigs.length === 0 && findConfigInFolder(request) !== undefined
    ? { outcome: "failed", error: { kind: "no-file-imports-projection", projection } }
    : { outcome: "ok", value: { projection, teamConfigs } };
};

export const findTeamConfigs = (
  request: TeamConfigsRequest,
): Result<readonly VersionOneProjection[], TeamConfigRefusal> => {
  if (request.projections.length === 0) {
    return { outcome: "ok", value: [] };
  }
  const candidates = gatheredOutcomes({
    outcomes: listCandidates(request).map((file) =>
      listedOutcome({ outcome: readCandidate({ ...request, file }) }),
    ),
  });
  if (candidates.outcome === "failed") {
    return candidates;
  }
  return gatheredOutcomes({
    outcomes: request.projections.map((projection) =>
      listedOutcome({
        outcome: findTeamConfig({
          trackedPaths: request.trackedPaths,
          candidates: candidates.value,
          projection,
        }),
      }),
    ),
  });
};
