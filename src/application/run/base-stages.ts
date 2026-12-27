import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { LandingDirectivesPort } from "../ports/engine/landing-directives-port.ts";
import type { GitCommitPort } from "../ports/git-commit-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import { createBaseReads } from "./base/base-reads.ts";
import { createResolvedBase } from "./base/resolved-base.ts";
import type { MapSettingsTextToVendored } from "./touched-set/vendored-changes.ts";
import type { VersionTwoStages } from "./version-two-run.ts";

export const createBaseStage =
  (resolving: {
    readonly git: GitCommitPort;
    readonly repoRoot: AbsolutePath;
  }): VersionTwoStages["base"] =>
  (stage) =>
    createResolvedBase({ baseRequest: stage.request, ...resolving });

export const createReadsStage =
  (reading: {
    readonly git: Pick<GitPort, "changedSince" | "renamedSince" | "textInBase">;
    readonly directives: LandingDirectivesPort;
    readonly repoRoot: AbsolutePath;
    readonly settingsFile: RepoPath;
    readonly mapSettingsTextToVendored: MapSettingsTextToVendored;
  }): VersionTwoStages["reads"] =>
  (stage) =>
    createBaseReads({ base: stage.base, ...reading });
