import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { ImportSpecifierSite } from "../../../domain/runner/written-import-types.ts";

export type ReadImportSpecifierSites = (request: {
  readonly file: RepoPath;
  readonly text: string;
}) => Result<readonly ImportSpecifierSite[], EngineFailure>;

export type LoadImportSpecifierSites = () => Promise<
  Result<ReadImportSpecifierSites, EngineFailure>
>;
