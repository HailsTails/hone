import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { mapChangesToEffects } from "./record-command-effects.ts";

describe("mapChangesToEffects", () => {
  it("plans file creation after its parent and keeps the text of a removed file", () => {
    const keywordJson = createAbsoluteRoot("/repo/hone-records/debt/loop-keyword.json");
    assert(keywordJson.outcome === "ok");
    const rebindingJson = createAbsoluteRoot("/repo/hone-records/debt/rebinding.json");
    assert(rebindingJson.outcome === "ok");
    const debt = createAbsoluteRoot("/repo/hone-records/debt");
    assert(debt.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const created = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(created.outcome === "ok");
    const removed = createRepoPath("hone-records/debt/rebinding.json");
    assert(removed.outcome === "ok");

    const planned = mapChangesToEffects({
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "pruned" }),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: {
          kindOf: vi
            .fn<EntryKindPort["kindOf"]>()
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("directory"),
        },
        path: {
          join: vi
            .fn<PathPort["join"]>()
            .mockReturnValueOnce(keywordJson.value)
            .mockReturnValueOnce(rebindingJson.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi
            .fn<PathPort["directoryOf"]>()
            .mockReturnValueOnce(debt.value)
            .mockReturnValueOnce("/repo/hone-records"),
        },
      },
      repoRoot: repoRoot.value,
      changes: { write: [{ file: created.value, text: "debt" }], remove: [removed.value] },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        effects: [
          { kind: "create-directory", path: debt.value },
          { kind: "create-file", path: keywordJson.value, text: "debt" },
          { kind: "remove-restorable-file", path: rebindingJson.value, original: "pruned" },
        ],
        created: [created.value],
        changed: [],
        removed: [removed.value],
      },
    });
  });

  it("keeps the original text of a replacement and skips an unchanged file", () => {
    const eslintMjs = createAbsoluteRoot("/repo/hone.eslint.mjs");
    assert(eslintMjs.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath("hone.eslint.mjs");
    assert(projection.outcome === "ok");
    const declaration = createRepoPath("hone.eslint.d.mts");
    assert(declaration.outcome === "ok");

    const planned = mapChangesToEffects({
      queries: {
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: "old projection" })
            .mockReturnValueOnce({ outcome: "ok", value: "same declaration" }),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("file") },
        path: {
          join: vi
            .fn<PathPort["join"]>()
            .mockReturnValueOnce(eslintMjs.value)
            .mockReturnValueOnce("/repo/hone.eslint.d.mts"),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      repoRoot: repoRoot.value,
      changes: {
        write: [
          { file: projection.value, text: "new projection" },
          { file: declaration.value, text: "same declaration" },
        ],
        remove: [],
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        effects: [
          {
            kind: "replace-file",
            path: eslintMjs.value,
            text: "new projection",
            original: "old projection",
          },
        ],
        created: [],
        changed: [projection.value],
        removed: [],
      },
    });
  });

  it("refuses a file it would remove that cannot be read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const rebindingJson = createAbsoluteRoot("/repo/hone-records/debt/rebinding.json");
    assert(rebindingJson.outcome === "ok");
    const removed = createRepoPath("hone-records/debt/rebinding.json");
    assert(removed.outcome === "ok");
    const changes = { write: [], remove: [removed.value] };

    const planned = mapChangesToEffects({
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
            outcome: "failed",
            error: {
              kind: "unreadable",
              path: "/repo/hone-records/debt/rebinding.json",
              detail: "EACCES",
            },
          }),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi
            .fn<PathPort["join"]>()
            .mockReturnValueOnce("/repo/hone-records/debt/rebinding.json"),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      repoRoot: repoRoot.value,
      changes,
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: {
          kind: "removed-file-unreadable",
          path: rebindingJson.value,
          detail: "EACCES",
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
  });

  it("refuses a file that cannot be placed in the repository, reading nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath("hone.eslint.mjs");
    assert(projection.outcome === "ok");
    const read = vi.fn<FileTextPort["read"]>();
    const changes = { write: [{ file: projection.value, text: "projection" }], remove: [] };

    const planned = mapChangesToEffects({
      queries: {
        fileText: { read, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce("hone.eslint.mjs"),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      repoRoot: repoRoot.value,
      changes,
    });

    expect({ planned, read: read.mock.calls }).toEqual({
      planned: {
        outcome: "failed",
        error: {
          kind: "unplaceable-path",
          file: "hone.eslint.mjs",
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      read: [],
    });
  });
});
