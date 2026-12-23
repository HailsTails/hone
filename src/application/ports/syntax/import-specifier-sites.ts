import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ImportSpecifierSite } from "../../../domain/runner/written-import-types.ts";

export type ReadImportSpecifierSites = (request: {
  readonly file: RepoPath;
  readonly text: string;
}) => Result<readonly ImportSpecifierSite[], LoadFailure>;

export type LoadImportSpecifierSites = () => Promise<Result<ReadImportSpecifierSites, LoadFailure>>;
