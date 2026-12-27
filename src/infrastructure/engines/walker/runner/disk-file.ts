import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { WalkerDisk, WalkerFile } from "./pieces/walker-piece.ts";

export const createDiskFile = (request: {
  readonly disk: WalkerDisk;
  readonly file: RepoPath;
}): WalkerFile => ({
  file: request.file,
  readText: () => {
    const text = request.disk.readText({ path: `${request.disk.root}/${request.file}` });
    return text.outcome === "ok"
      ? text
      : {
          outcome: "failed",
          error: { kind: "file-unreadable", file: request.file, detail: text.error.detail },
        };
  },
});
