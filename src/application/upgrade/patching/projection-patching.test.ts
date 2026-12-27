import { assert, describe, expect, it, vi } from "vitest";

import type { UpgradeLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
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

const REPO = "/repo";

const ORIGINAL =
  'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\nexport default [{ rules: { "hone-cd2/no-restricted-syntax": "error" } }];\n';

const PATCHED =
  'import piece0 from "@hailstails/hone/reused-rules/eslint";\nexport default [{ rules: { "hone-cd2/no-restricted-syntax": "error" } }];\n';

const PROJECTION = "disciplines.eslint.mjs";

const PROJECTION_PATH = "/repo/disciplines.eslint.mjs";

const CONFIG = "eslint.config.mjs";

const CONFIG_PATH = "/repo/eslint.config.mjs";

const UNPLACEABLE = {
  kind: "unplaceable-path",
  file: PROJECTION,
  unrestored: [],
  removedByVersionOne: [],
} as const;

describe("patchedProjectionsOf", () => {
  it("writes the version 2 text the engine maps a tracked version 1 projection to, reading it again for the original it keeps, and reads no other file", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const paths = everyOk({
      entries: [PROJECTION, "eslint.config.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const mapImports = vi
      .fn<VersionOneImportsMapping>()
      .mockResolvedValueOnce({ outcome: "ok", value: { text: PATCHED, droppedNamespaces: [] } });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL })
      .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL });
    const replacement = {
      kind: "replace-file",
      path: projectionPath.value,
      text: PATCHED,
      original: ORIGINAL,
    } as const;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "all-applied",
      settled: [{ effect: replacement, outcome: "applied" }],
    });

    const patched = await patchedProjectionsOf({
      mapImports,
      queries: {
        fileText: { read, exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present") },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(projectionPath.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: repo.value,
      trackedPaths: paths.value,
    });

    expect(patched).toEqual({
      outcome: "ok",
      value: [{ kind: "file-replaced", path: projectionPath.value, original: ORIGINAL }],
    });
    expect([mapImports.mock.calls, read.mock.calls, apply.mock.calls]).toEqual([
      [[{ file: PROJECTION, text: ORIGINAL }]],
      [[{ path: projectionPath.value }], [{ path: projectionPath.value }]],
      [[{ effects: [replacement] }]],
    ]);
  });

  it("patches nothing for a tracked projection missing from the working tree", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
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
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(projectionPath.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: repo.value,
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const projectionText =
      'export default [{ rules: { "hone-cd2/no-restricted-syntax": "error" } }];\n';
    const mapImports = vi.fn<VersionOneImportsMapping>().mockResolvedValueOnce({
      outcome: "ok",
      value: { text: projectionText, droppedNamespaces: [] },
    });
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce({ outcome: "all-applied", settled: [] });

    const patched = await patchedProjectionsOf({
      mapImports,
      queries: {
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: projectionText }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(projectionPath.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: repo.value,
      trackedPaths: [projection.value],
    });

    expect(patched).toEqual({ outcome: "ok", value: [] });
    expect(apply.mock.calls).toEqual([[{ effects: [] }]]);
  });

  it.each([
    {
      naming: "a rule",
      dropped: ["hone-cd2"],
      namespace: "hone-cd2",
      config:
        'import projection from "./disciplines.eslint.mjs";\nexport default [...projection, { rules: { "hone-cd2/no-restricted-syntax": "off" } }];\n',
    },
    {
      naming: "the quoted plugin key",
      dropped: ["hone-cd2"],
      namespace: "hone-cd2",
      config:
        "import projection from \"./disciplines.eslint.mjs\";\nexport default [...projection, { plugins: { 'hone-cd2' : {} } }];\n",
    },
    {
      naming: "the unquoted plugin key",
      dropped: ["hone"],
      namespace: "hone",
      config:
        'import projection from "./disciplines.eslint.mjs";\nexport default [...projection, { plugins: { hone: {} } }];\n',
    },
    {
      naming: "a rule, the second of two dropped,",
      dropped: ["hone-cd27", "hone-cd2"],
      namespace: "hone-cd2",
      config:
        'import projection from "./disciplines.eslint.mjs";\nexport default [...projection, { rules: { "hone-cd2/no-restricted-syntax": "off" } }];\n',
    },
  ])(
    "refuses naming the team config that still names $naming of a namespace the engine dropped, applying nothing",
    async ({ dropped, namespace, config }) => {
      const repo = createAbsoluteRoot(REPO);
      assert(repo.outcome === "ok");
      const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
      assert(projectionPath.outcome === "ok");
      const configPath = createAbsoluteRoot(CONFIG_PATH);
      assert(configPath.outcome === "ok");
      const paths = everyOk({ entries: [PROJECTION, CONFIG] as const, resolve: createRepoPath });
      assert(paths.outcome === "ok");
      const apply = vi.fn<ProofEffects["apply"]>();

      const patched = await patchedProjectionsOf({
        mapImports: vi.fn<VersionOneImportsMapping>().mockResolvedValueOnce({
          outcome: "ok",
          value: { text: PATCHED, droppedNamespaces: dropped },
        }),
        queries: {
          fileText: {
            read: vi
              .fn<FileTextPort["read"]>()
              .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL })
              .mockReturnValueOnce({ outcome: "ok", value: config }),
            exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
          },
          entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
          path: {
            join: vi
              .fn<PathPort["join"]>()
              .mockReturnValueOnce(projectionPath.value)
              .mockReturnValueOnce(configPath.value),
            relative: vi.fn<PathPort["relative"]>(),
            directoryOf: vi.fn<PathPort["directoryOf"]>(),
          },
        },
        effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
        repoRoot: repo.value,
        trackedPaths: paths.value,
      });

      expect(patched).toEqual({
        outcome: "failed",
        error: {
          kind: "dropped-namespace-named",
          projection: PROJECTION,
          namespace,
          file: CONFIG,
          unrestored: [],
          removedByVersionOne: [],
        },
      });
      expect(apply).not.toHaveBeenCalled();
    },
  );

  it("writes the version 2 text when the engine drops a namespace no team config names", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const configPath = createAbsoluteRoot(CONFIG_PATH);
    assert(configPath.outcome === "ok");
    const paths = everyOk({ entries: [PROJECTION, CONFIG] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const config =
      'import projection from "./disciplines.eslint.mjs";\nexport default [...projection, { rules: { "hone-cd27/focused-tests": "off" } }];\n';
    const replacement = {
      kind: "replace-file",
      path: projectionPath.value,
      text: PATCHED,
      original: ORIGINAL,
    } as const;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "all-applied",
      settled: [{ effect: replacement, outcome: "applied" }],
    });

    const patched = await patchedProjectionsOf({
      mapImports: vi.fn<VersionOneImportsMapping>().mockResolvedValueOnce({
        outcome: "ok",
        value: { text: PATCHED, droppedNamespaces: ["hone-cd2"] },
      }),
      queries: {
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL })
            .mockReturnValueOnce({ outcome: "ok", value: config })
            .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi
            .fn<PathPort["join"]>()
            .mockReturnValueOnce(projectionPath.value)
            .mockReturnValueOnce(configPath.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: repo.value,
      trackedPaths: paths.value,
    });

    expect(patched).toEqual({
      outcome: "ok",
      value: [{ kind: "file-replaced", path: projectionPath.value, original: ORIGINAL }],
    });
    expect(apply.mock.calls).toEqual([[{ effects: [replacement] }]]);
  });

  it("refuses naming a tracked projection whose imports the engine cannot map, applying nothing", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const apply = vi.fn<ProofEffects["apply"]>();
    const unmapped: UpgradeLoadFailure = {
      kind: "unexpected-error",
      detail: "the folder of disciplines.eslint.mjs is not an absolute path",
    };

    const patched = await patchedProjectionsOf({
      mapImports: vi
        .fn<VersionOneImportsMapping>()
        .mockResolvedValueOnce({ outcome: "failed", error: unmapped }),
      queries: {
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: ORIGINAL }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(projectionPath.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: repo.value,
      trackedPaths: [projection.value],
    });

    expect(patched).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-imports-unmapped",
        file: PROJECTION,
        failure: unmapped,
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("refuses naming a tracked projection it cannot read, applying nothing", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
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
            error: { kind: "unreadable", path: projectionPath.value, detail: "ENOENT" },
          }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(projectionPath.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      repoRoot: repo.value,
      trackedPaths: [projection.value],
    });

    expect(patched).toEqual({
      outcome: "failed",
      error: {
        kind: "plan-refused",
        refusal: {
          kind: "team-config-refused",
          refusal: { kind: "config-candidate-unreadable", file: PROJECTION, detail: "ENOENT" },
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
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const unrestored = [
      {
        written: "file-replaced",
        path: projectionPath.value,
        detail: { kind: "undo-failed", detail: "EBUSY" },
      },
    ] satisfies readonly Unrestored[];
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce(unrestored);
    const refusal = {
      kind: "oracle-failed",
      failure: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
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
      repoRoot: repo.value,
      writes: [{ kind: "file-replaced", path: projectionPath.value, original: ORIGINAL }],
      refusal,
    });

    expect(restored).toEqual({ ...refusal, unrestored });
  });

  it("deletes what version 1's own project created, then puts back its rewrite, then the original bytes, newest first", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const created = createAbsoluteRoot("/repo/acme/rules/principles/acme.md");
    assert(created.outcome === "ok");
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const refusal = { ...UNPLACEABLE, file: projection.value };

    const restored = restoredOriginalProjections({
      queries: {
        path: {
          join: vi.fn<PathPort["join"]>(),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { undo },
      repoRoot: repo.value,
      writes: [
        { kind: "file-replaced", path: projectionPath.value, original: ORIGINAL },
        { kind: "file-replaced", path: projectionPath.value, original: PATCHED },
        { kind: "file-created", path: created.value },
      ],
      refusal,
    });

    expect(restored).toEqual(refusal);
    expect(undo.mock.calls).toEqual([
      [
        {
          writes: [
            { kind: "file-created", path: created.value },
            { kind: "file-replaced", path: projectionPath.value, original: PATCHED },
            { kind: "file-replaced", path: projectionPath.value, original: ORIGINAL },
          ],
        },
      ],
    ]);
  });

  it("puts back nothing for a projection that version 1's own project removed", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const projectionPath = createAbsoluteRoot(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValueOnce([]);
    const refusal = {
      ...UNPLACEABLE,
      file: projection.value,
      removedByVersionOne: [projection.value],
    };

    const restored = restoredOriginalProjections({
      queries: {
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce(projectionPath.value),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { undo },
      repoRoot: repo.value,
      writes: [{ kind: "file-replaced", path: projectionPath.value, original: ORIGINAL }],
      refusal,
    });

    expect(restored).toEqual(refusal);
    expect(undo.mock.calls).toEqual([[{ writes: [] }]]);
  });
});
