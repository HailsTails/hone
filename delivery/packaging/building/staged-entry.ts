import type { EntryDisposition } from "../../install-proof/install-proof-plan.ts";
import type { CopiedEntry } from "../../install-proof/install-proof-ports.ts";
import { TEST_FOLDERS } from "./package-plan.ts";

const LEFT_OUT_FOLDERS: ReadonlySet<string> = new Set([...TEST_FOLDERS, "node_modules"]);

const LEFT_OUT_FILE_SUFFIX = ".test.ts";

export const mapCopiedEntryToDisposition = (entry: CopiedEntry): EntryDisposition => {
  if (entry.entryKind === "folder") {
    return LEFT_OUT_FOLDERS.has(entry.name) ? "left-out" : "kept";
  }
  return entry.name.endsWith(LEFT_OUT_FILE_SUFFIX) ? "left-out" : "kept";
};
