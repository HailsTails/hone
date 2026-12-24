import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";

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
}) => Result<readonly ImportSpecifierSite[], EngineFailure>;

export type LoadImportSpecifierSites = () => Promise<
  Result<ReadImportSpecifierSites, EngineFailure>
>;
