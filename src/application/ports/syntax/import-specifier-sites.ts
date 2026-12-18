import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";

export type ImportSpecifierSite =
  | {
      readonly site: "literal";
      readonly text: string;
      readonly start: number;
      readonly end: number;
      readonly line: number;
    }
  | { readonly site: "computed"; readonly line: number };

export type ReadImportSpecifierSites = (request: {
  readonly file: RepoPath;
  readonly text: string;
}) => Result<readonly ImportSpecifierSite[], LoadFailure>;

export type LoadImportSpecifierSites = () => Promise<Result<ReadImportSpecifierSites, LoadFailure>>;
