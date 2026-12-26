import type { createTemporaryDirectoryOutside } from "../../src/infrastructure/node/file-system/temporary-directory-port.ts";
import { mapTemporaryDirectoryFailureToText } from "../../src/infrastructure/printed-report/temporary-directory-failure-text.ts";
import type {
  TemporaryFolderFailure,
  TemporaryFolderPlace,
  TemporaryFolderPort,
} from "./temporary-folder-port.ts";

const FAILURE_KINDS: Readonly<Record<TemporaryFolderPlace, TemporaryFolderFailure["kind"]>> = {
  sample: "temporary-folder-unwritten",
  "target-index": "target-index-directory-uncreatable",
};

export const createTemporaryFolderPort = (options: {
  readonly allocateOutside: typeof createTemporaryDirectoryOutside;
}): TemporaryFolderPort => ({
  write: (request) => {
    const folder = options.allocateOutside({ outside: request.outside });
    return folder.outcome === "failed"
      ? {
          outcome: "failed",
          error: {
            kind: FAILURE_KINDS[request.place],
            detail: mapTemporaryDirectoryFailureToText({ failure: folder.error.failure }),
          },
        }
      : folder;
  },
});
