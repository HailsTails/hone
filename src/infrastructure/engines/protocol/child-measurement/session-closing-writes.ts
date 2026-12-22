import type { DirectoryRemovalPort } from "../../../../application/ports/file-system/directory-removal-port.ts";
import type { FileCreationPort } from "../../../../application/ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { MeasurementSessions } from "./measurement-sessions.ts";

type RepositoryWrites = {
  readonly fileText: FileTextPort;
  readonly fileCreation: FileCreationPort;
  readonly fileRemoval: FileRemovalPort;
  readonly directoryRemoval: DirectoryRemovalPort;
};

const createClosingChange =
  <Request extends { readonly path: string }, Outcome>(request: {
    readonly sessions: Pick<MeasurementSessions, "closeReaching">;
    readonly change: (given: Request) => Outcome;
  }) =>
  (given: Request): Outcome => {
    const changed = request.change(given);
    request.sessions.closeReaching({ path: given.path });
    return changed;
  };

export const createSessionClosingWrites = (
  request: RepositoryWrites & { readonly sessions: Pick<MeasurementSessions, "closeReaching"> },
): RepositoryWrites => {
  const { sessions } = request;
  return {
    fileText: {
      read: request.fileText.read,
      exists: request.fileText.exists,
      write: createClosingChange({ sessions, change: request.fileText.write }),
    },
    fileCreation: {
      createNew: createClosingChange({ sessions, change: request.fileCreation.createNew }),
    },
    fileRemoval: {
      remove: createClosingChange({ sessions, change: request.fileRemoval.remove }),
    },
    directoryRemoval: {
      removeEmpty: createClosingChange({ sessions, change: request.directoryRemoval.removeEmpty }),
    },
  };
};
