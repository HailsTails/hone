import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { mapChangesToEffects } from "./record-command-effects.ts";

describe("mapChangesToEffects", () => {
  it("plans file creation after its parent and keeps the text of a removed file", () => {
    const roots = everyOk({
      entries: [
        "/repo/hone-records/debt/loop-keyword.json",
        "/repo/hone-records/debt/rebinding.json",
        "/repo/hone-records/debt",
        "/repo",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [keywordJson, rebindingJson, debt, repoRoot] = roots.value;
    const created = repoPathOf("hone-records/debt/loop-keyword.json");
    const removed = repoPathOf("hone-records/debt/rebinding.json");
    const createdPath = keywordJson;
    const removedPath = rebindingJson;
    const folder = debt;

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
            .mockReturnValueOnce(createdPath)
            .mockReturnValueOnce(removedPath),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi
            .fn<PathPort["directoryOf"]>()
            .mockReturnValueOnce(folder)
            .mockReturnValueOnce("/repo/hone-records"),
        },
      },
      repoRoot: repoRoot,
      changes: { write: [{ file: created, text: "debt" }], remove: [removed] },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        effects: [
          { kind: "create-directory", path: folder },
          { kind: "create-file", path: createdPath, text: "debt" },
          { kind: "remove-restorable-file", path: removedPath, original: "pruned" },
        ],
        created: [created],
        changed: [],
        removed: [removed],
      },
    });
  });

  it("keeps the original text of a replacement and skips an unchanged file", () => {
    const roots = everyOk({
      entries: ["/repo/hone.eslint.mjs", "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [eslintMjs, repoRoot] = roots.value;
    const projection = repoPathOf("hone.eslint.mjs");
    const projectionPath = eslintMjs;
    const declaration = repoPathOf("hone.eslint.d.mts");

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
            .mockReturnValueOnce(projectionPath)
            .mockReturnValueOnce("/repo/hone.eslint.d.mts"),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      repoRoot: repoRoot,
      changes: {
        write: [
          { file: projection, text: "new projection" },
          { file: declaration, text: "same declaration" },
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
            path: projectionPath,
            text: "new projection",
            original: "old projection",
          },
        ],
        created: [],
        changed: [projection],
        removed: [],
      },
    });
  });

  it("refuses a file it would remove that cannot be read", () => {
    const roots = everyOk({
      entries: ["/repo", "/repo/hone-records/debt/rebinding.json"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, rebindingJson] = roots.value;
    const changes = { write: [], remove: [repoPathOf("hone-records/debt/rebinding.json")] };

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
      repoRoot: repoRoot,
      changes,
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: {
          kind: "removed-file-unreadable",
          path: rebindingJson,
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
    const read = vi.fn<FileTextPort["read"]>();
    const changes = {
      write: [{ file: repoPathOf("hone.eslint.mjs"), text: "projection" }],
      remove: [],
    };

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
          file: repoPathOf("hone.eslint.mjs"),
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      read: [],
    });
  });
});
