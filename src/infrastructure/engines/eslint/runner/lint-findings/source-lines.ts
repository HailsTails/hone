import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { RunnerOutcome } from "../../../../../domain/runner/runner-failure.ts";
import { mapSourceToLines } from "../../../../../domain/source-lines.ts";

export type LinesReader = (request: {
  readonly file: RepoPath;
}) => RunnerOutcome<readonly string[]>;

export const createLinesReader =
  (request: {
    readonly fileText: Pick<FileTextPort, "read">;
    readonly path: PathPort;
    readonly repoRoot: AbsolutePath;
  }): LinesReader =>
  ({ file }) => {
    const text = request.fileText.read({
      path: request.path.join({ segments: [request.repoRoot, file] }),
    });
    if (text.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "file-unreadable", file, detail: text.error.detail },
      };
    }
    return { outcome: "ok", value: mapSourceToLines(text.value) };
  };
