import type { GitPort, GitTreePort } from "../../../application/ports/git-port.ts";
import type {
  CreateExceptionBaseReader,
  ExceptionBaseReader,
} from "../../../application/ports/upgrade/exception-repository.ts";
import type { StructuralExceptionEntry } from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { sortInTextOrder, mapPathToRecordsFileStanding } from "./exception-layout-files.ts";
import { mapTextToExceptionEntries } from "./exception-records.ts";

export type ExceptionBaseReaderPorts = {
  readonly git: Pick<GitPort, "textInBase">;
  readonly gitTree: GitTreePort;
};

type ExceptionBaseReaderRequest = ExceptionBaseReaderPorts & {
  readonly exceptionsFile: RepoPath;
  readonly exceptionsFolder: RepoPath;
};

type ReadingAt = ExceptionBaseReaderRequest & {
  readonly repoRoot: AbsolutePath;
  readonly commit: Commit;
};

const readFileEntries = (
  request: Pick<ReadingAt, "git" | "repoRoot" | "commit"> & { readonly file: RepoPath },
): Result<readonly StructuralExceptionEntry[], GitFailure> => {
  const text = request.git.textInBase({
    repoRoot: request.repoRoot,
    commit: request.commit,
    file: request.file,
  });
  if (text.outcome === "failed") {
    return text;
  }
  return {
    outcome: "ok",
    value:
      text.value.presence === "present-in-base"
        ? mapTextToExceptionEntries({ text: text.value.text })
        : [],
  };
};

const readEntriesAt = (
  request: ReadingAt,
): Result<readonly StructuralExceptionEntry[], GitFailure> => {
  const paths = request.gitTree.pathsAt({ repoRoot: request.repoRoot, commit: request.commit });
  if (paths.outcome === "failed") {
    return paths;
  }
  const files = sortInTextOrder({
    paths: paths.value.filter(
      (path) =>
        mapPathToRecordsFileStanding({
          path,
          exceptionsFile: request.exceptionsFile,
          exceptionsFolder: request.exceptionsFolder,
        }) === "records-file",
    ),
  });
  return files.reduce<Result<readonly StructuralExceptionEntry[], GitFailure>>(
    (sofar, file) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const read = readFileEntries({ ...request, file });
      return read.outcome === "failed"
        ? read
        : { outcome: "ok", value: [...sofar.value, ...read.value] };
    },
    { outcome: "ok", value: [] },
  );
};

export const createExceptionBaseReader =
  (request: ExceptionBaseReaderRequest): CreateExceptionBaseReader =>
  ({ repoRoot }): ExceptionBaseReader => ({
    readAt: ({ commit }) => readEntriesAt({ ...request, repoRoot, commit }),
  });
