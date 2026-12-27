import type {
  FileTextPort,
  FileWriteResult,
  ProjectedFileTextPort,
} from "../../ports/file-system/file-text-port.ts";
import type { ProofWrite } from "../../ports/upgrade/proof-outcome.ts";
import type { ProofWrites } from "./proof-writes.ts";

export type RecordedFileText = {
  readonly fileText: ProjectedFileTextPort;
  readonly writes: () => ProofWrites;
};

export const createRecordedFileText = (request: {
  readonly fileText: FileTextPort;
}): RecordedFileText => {
  const { fileText } = request;
  const recorded: ProofWrite[] = [];
  const write: ProjectedFileTextPort["write"] = ({ path, text }): FileWriteResult => {
    if (fileText.exists({ path }) === "absent") {
      const created = fileText.write({ path, text });
      if (created.outcome === "ok" || fileText.exists({ path }) === "present") {
        recorded.push({ kind: "file-created", path });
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
    recorded.push({ kind: "file-replaced", path, original: original.value });
    return fileText.write({ path, text });
  };
  return {
    fileText: { read: fileText.read, exists: fileText.exists, write },
    writes: () => [...recorded],
  };
};
