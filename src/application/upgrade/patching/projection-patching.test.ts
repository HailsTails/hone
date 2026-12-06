import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { ProofRefusal, Unrestored } from "../../ports/upgrade/proof-outcome.ts";
import {
  patchedProjectionsOf,
  restoredOriginalProjections,
  type VersionOneImportsMapping,
} from "./projection-patching.ts";

const REPO = absoluteRootOf("/repo");

const BODY = 'export default [{ rules: { "hone-cd2/no-restricted-syntax": "error" } }];\n';

const ORIGINAL =
  'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\nexport default [{ rules: { "hone-cd2/no-restricted-syntax": "error" } }];\n';

const PATCHED =
  'import piece0 from "@hailstails/hone/reused-rules/eslint";\nexport default [{ rules: { "hone-cd2/no-restricted-syntax": "error" } }];\n';

const PROJECTION = "disciplines.eslint.mjs";

const PROJECTION_PATH = absoluteRootOf("/repo/disciplines.eslint.mjs");

const CREATED = absoluteRootOf("/repo/acme/rules/principles/acme.md");

const UNPLACEABLE = {
  kind: "unplaceable-path",
  unrestored: [],
  removedByVersionOne: [],
} satisfies Omit<Extract<ProofRefusal, { kind: "unplaceable-path" }>, "file">;

describe("patchedProjectionsOf", () => {
  it("writes the version 2 text the engine maps a tracked version 1 projection to, reading it again for the original it keeps, and reads no other file", async () => {
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const eslintConfigFile = createRepoPath("eslint.config.mjs");
    assert(eslintConfigFile.outcome === "ok");

    const mapImports = vi
      .fn<VersionOneImportsMapping>()
      .mockResolvedValueOnce({ outcome: "ok", value: PATCHED });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL })
      .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL });
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "all-applied",
      settled: [
        {
          effect: {
            kind: "replace-file",
            path: PROJECTION_PATH,
            text: PATCHED,
            original: ORIGINAL,
          },
          outcome: "applied",
        },
      ],
    });

    const patched = await patchedProjectionsOf({
      mapImports,
      queries: {
        fileText: { read, exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present") },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(PROJECTION_PATH),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: REPO,
      trackedPaths: [projection.value, eslintConfigFile.value],
    });

    expect(patched).toEqual({
      outcome: "ok",
      value: [{ kind: "file-replaced", path: PROJECTION_PATH, original: ORIGINAL }],
    });
    expect([mapImports.mock.calls, read.mock.calls, apply.mock.calls]).toEqual([
      [[{ file: projection.value, text: ORIGINAL }]],
      [[{ path: PROJECTION_PATH }], [{ path: PROJECTION_PATH }]],
      [
        [
          {
            effects: [
              { kind: "replace-file", path: PROJECTION_PATH, text: PATCHED, original: ORIGINAL },
            ],
          },
        ],
      ],
    ]);
  });

  it("patches nothing for a tracked projection missing from the working tree", async () => {
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");

    const mapImports = vi.fn<VersionOneImportsMapping>();
    const read = vi.fn<FileTextPort["read"]>();
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce({ outcome: "all-applied", settled: [] });

    const patched = await patchedProjectionsOf({
      mapImports,
      queries: {
        fileText: { read, exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent") },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(PROJECTION_PATH),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: REPO,
      trackedPaths: [projection.value],
    });

    expect(patched).toEqual({ outcome: "ok", value: [] });
    expect([mapImports.mock.calls, read.mock.calls, apply.mock.calls]).toEqual([
      [],
      [],
      [[{ effects: [] }]],
    ]);
  });

  it("replaces nothing when the engine maps a tracked projection to its own text", async () => {
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");

    const mapImports = vi
      .fn<VersionOneImportsMapping>()
      .mockResolvedValueOnce({ outcome: "ok", value: BODY });
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce({ outcome: "all-applied", settled: [] });

    const patched = await patchedProjectionsOf({
      mapImports,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: BODY }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(PROJECTION_PATH),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: REPO,
      trackedPaths: [projection.value],
    });

    expect(patched).toEqual({ outcome: "ok", value: [] });
    expect(apply.mock.calls).toEqual([[{ effects: [] }]]);
  });

  it("refuses naming a tracked projection whose imports the engine cannot map, applying nothing", async () => {
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");

    const apply = vi.fn<ProofEffects["apply"]>();

    const patched = await patchedProjectionsOf({
      mapImports: vi.fn<VersionOneImportsMapping>().mockResolvedValueOnce({
        outcome: "failed",
        error: { detail: "no selected check draws on the hone-cd2 rules" },
      }),
      queries: {
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(PROJECTION_PATH),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: REPO,
      trackedPaths: [projection.value],
    });

    expect(patched).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-imports-unmapped",
        file: projection.value,
        detail: "no selected check draws on the hone-cd2 rules",
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("refuses naming a tracked projection it cannot read, applying nothing", async () => {
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");

    const apply = vi.fn<ProofEffects["apply"]>();
    const mapImports = vi.fn<VersionOneImportsMapping>();

    const patched = await patchedProjectionsOf({
      mapImports,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
            outcome: "failed",
            error: { kind: "unreadable", path: PROJECTION_PATH, detail: "ENOENT" },
          }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(PROJECTION_PATH),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: REPO,
      trackedPaths: [projection.value],
    });

    expect(patched).toEqual({
      outcome: "failed",
      error: {
        kind: "plan-refused",
        refusal: {
          kind: "team-config-refused",
          refusal: {
            kind: "config-candidate-unreadable",
            file: projection.value,
            detail: "ENOENT",
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect([apply.mock.calls, mapImports.mock.calls]).toEqual([[], []]);
  });
});

describe("restoredOriginalProjections", () => {
  it("retains an oracle refusal and the projection it could not restore", () => {
    const unrestored = [
      { written: "file-replaced", path: PROJECTION_PATH, detail: "EBUSY" },
    ] satisfies readonly Unrestored[];
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);
    const refusal = {
      kind: "oracle-failed",
      failure: { kind: "version-one-run-failed", detail: "runner failed" },
      unrestored: [],
      removedByVersionOne: [],
    } satisfies ProofRefusal;

    const restored = restoredOriginalProjections({
      queries: {
        path: {
          join: vi.fn<PathPort["join"]>(),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { undo },
      repoRoot: REPO,
      writes: [{ kind: "file-replaced", path: PROJECTION_PATH, original: ORIGINAL }],
      refusal,
    });

    expect(restored).toEqual({ ...refusal, unrestored });
  });

  it("deletes what version 1's own project created, then puts back its rewrite, then the original bytes, newest first", () => {
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const refusal: ProofRefusal = { ...UNPLACEABLE, file: projection.value };

    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);

    const restored = restoredOriginalProjections({
      queries: {
        path: {
          join: vi.fn<PathPort["join"]>(),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { undo },
      repoRoot: REPO,
      writes: [
        { kind: "file-replaced", path: PROJECTION_PATH, original: ORIGINAL },
        { kind: "file-replaced", path: PROJECTION_PATH, original: PATCHED },
        { kind: "file-created", path: CREATED },
      ],
      refusal,
    });

    expect(restored).toEqual(refusal);
    expect(undo.mock.calls).toEqual([
      [
        {
          writes: [
            { kind: "file-created", path: CREATED },
            { kind: "file-replaced", path: PROJECTION_PATH, original: PATCHED },
            { kind: "file-replaced", path: PROJECTION_PATH, original: ORIGINAL },
          ],
        },
      ],
    ]);
  });

  it("puts back nothing for a projection that version 1's own project removed", () => {
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");

    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);
    const refusal: ProofRefusal = {
      ...UNPLACEABLE,
      file: projection.value,
      removedByVersionOne: [projection.value],
    };

    const restored = restoredOriginalProjections({
      queries: {
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(PROJECTION_PATH),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { undo },
      repoRoot: REPO,
      writes: [{ kind: "file-replaced", path: PROJECTION_PATH, original: ORIGINAL }],
      refusal,
    });

    expect(restored).toEqual(refusal);
    expect(undo.mock.calls).toEqual([[{ writes: [] }]]);
  });
});
