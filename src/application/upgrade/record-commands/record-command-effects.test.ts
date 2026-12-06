import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { mapChangesToEffects } from "./record-command-effects.ts";

describe("mapChangesToEffects", () => {
  it("plans file creation after its parent and keeps the text of a removed file", () => {
    const paths = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "hone-records/debt/rebinding.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [loopKeywordJson, rebindingJson] = paths.value;

    const created = loopKeywordJson;
    const removed = rebindingJson;
    const createdPath = absoluteRootOf("/repo/hone-records/debt/loop-keyword.json");
    const removedPath = absoluteRootOf("/repo/hone-records/debt/rebinding.json");
    const folder = absoluteRootOf("/repo/hone-records/debt");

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
      repoRoot: absoluteRootOf("/repo"),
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
    const paths = everyOk({
      entries: ["hone.eslint.mjs", "hone.eslint.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, honeEslintDMts] = paths.value;

    const projection = honeEslintMjs;
    const projectionPath = absoluteRootOf("/repo/hone.eslint.mjs");
    const declaration = honeEslintDMts;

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
      repoRoot: absoluteRootOf("/repo"),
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
    const rebindingJson = createRepoPath("hone-records/debt/rebinding.json");
    assert(rebindingJson.outcome === "ok");

    const changes = { write: [], remove: [rebindingJson.value] };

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
      repoRoot: absoluteRootOf("/repo"),
      changes,
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: {
          kind: "removed-file-unreadable",
          path: absoluteRootOf("/repo/hone-records/debt/rebinding.json"),
          detail: "EACCES",
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
  });

  it("refuses a file that cannot be placed in the repository, reading nothing", () => {
    const honeEslintMjs = createRepoPath("hone.eslint.mjs");
    assert(honeEslintMjs.outcome === "ok");

    const read = vi.fn<FileTextPort["read"]>();
    const changes = {
      write: [{ file: honeEslintMjs.value, text: "projection" }],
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
      repoRoot: absoluteRootOf("/repo"),
      changes,
    });

    expect({ planned, read: read.mock.calls }).toEqual({
      planned: {
        outcome: "failed",
        error: {
          kind: "unplaceable-path",
          file: honeEslintMjs.value,
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      read: [],
    });
  });
});
