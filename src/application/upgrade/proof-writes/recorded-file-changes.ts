import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { FileRemovalPort } from "../../ports/file-system/file-removal-port.ts";
import type {
  FileTextPort,
  FileWriteResult,
  ProjectedFileTextPort,
} from "../../ports/file-system/file-text-port.ts";
import type { ProofWrite } from "../../ports/upgrade/proof-outcome.ts";
import type { ProofWrites } from "./proof-writes.ts";

export type RecordedFileChanges = {
  readonly fileText: ProjectedFileTextPort;
  readonly fileRemoval: FileRemovalPort;
  readonly writes: () => ProofWrites;
};

type ChangedPorts = { readonly fileText: FileTextPort; readonly fileRemoval: FileRemovalPort };

type Recording = ChangedPorts & { readonly record: (write: ProofWrite) => void };

const createRecordedWrite =
  ({ fileText, record }: Recording): ProjectedFileTextPort["write"] =>
  ({ path, text }): FileWriteResult => {
    if (fileText.exists({ path }) === "absent") {
      const created = fileText.write({ path, text });
      if (created.outcome === "ok" || fileText.exists({ path }) === "present") {
        record({ kind: "file-created", path });
      }
      return created;
    }
    const original = fileText.read({ path });
    if (original.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "unwritable", path, detail: original.error.detail },
      };
    }
    record({ kind: "file-replaced", path, original: original.value });
    return fileText.write({ path, text });
  };

const removeBrokenLink = (
  request: Recording & { readonly path: AbsolutePath },
): ReturnType<FileRemovalPort["remove"]> => {
  const { path } = request;
  const removed = request.fileRemoval.remove({ path });
  if (removed.outcome === "ok") {
    request.record({ kind: "broken-link-removed", path });
  }
  return removed;
};

const createRecordedRemove =
  (recording: Recording): FileRemovalPort["remove"] =>
  ({ path }) => {
    const { fileText, fileRemoval, record } = recording;
    if (!isAbsolutePath(path)) {
      return {
        outcome: "failed",
        error: { kind: "unremovable", path, detail: "the path is not absolute" },
      };
    }
    const original = fileText.read({ path });
    if (original.outcome === "failed") {
      if (fileText.exists({ path }) === "absent") {
        return removeBrokenLink({ ...recording, path });
      }
      return {
        outcome: "failed",
        error: { kind: "unremovable", path, detail: original.error.detail },
      };
    }
    const removed = fileRemoval.remove({ path });
    if (removed.outcome === "ok" || fileText.exists({ path }) === "absent") {
      record({ kind: "file-removed", path, original: original.value });
    }
    return removed;
  };

export const createRecordedFileChanges = (ports: ChangedPorts): RecordedFileChanges => {
  const recorded: ProofWrite[] = [];
  const recording: Recording = {
    ...ports,
    record: (write) => {
      recorded.push(write);
    },
  };
  return {
    fileText: {
      read: ports.fileText.read,
      exists: ports.fileText.exists,
      write: createRecordedWrite(recording),
    },
    fileRemoval: { remove: createRecordedRemove(recording) },
    writes: () => [...recorded],
  };
};
