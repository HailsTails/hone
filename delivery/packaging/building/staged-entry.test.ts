import { describe, expect, it } from "vitest";

import type { EntryDisposition } from "../../install-proof/install-proof-plan.ts";
import type { CopiedEntry } from "../../install-proof/install-proof-ports.ts";
import { mapCopiedEntryToDisposition } from "./staged-entry.ts";

describe("mapCopiedEntryToDisposition", () => {
  it.each<{ entry: CopiedEntry; disposition: EntryDisposition }>([
    { entry: { name: "tests", entryKind: "folder" }, disposition: "left-out" },
    { entry: { name: "node_modules", entryKind: "folder" }, disposition: "left-out" },
    { entry: { name: "run-check.test.ts", entryKind: "file" }, disposition: "left-out" },
    { entry: { name: "domain", entryKind: "folder" }, disposition: "kept" },
    { entry: { name: "hone.ts", entryKind: "file" }, disposition: "kept" },
  ])("decides $entry.name is $disposition in the bundling stage", ({ entry, disposition }) => {
    const decided = mapCopiedEntryToDisposition(entry);

    expect(decided).toBe(disposition);
  });
});
