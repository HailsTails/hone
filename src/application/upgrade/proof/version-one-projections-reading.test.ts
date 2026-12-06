import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ProofWrites } from "../proof-writes/proof-writes.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";
import {
  type VersionOneProjectionSources,
  versionOneProjectionsOver,
} from "./version-one-projections-reading.ts";

const DISCIPLINES_ESLINT_MJS = "disciplines.eslint.mjs";

const A_DISCIPLINES_ESLINT_MJS = "packages/a/disciplines.eslint.mjs";

const GONE_DISCIPLINES_ESLINT_MJS = "gone/disciplines.eslint.mjs";

const ESLINT_CONFIG_MJS = "eslint.config.mjs";

const ROOT_WRITE = {
  effect: "unchanged",
} satisfies Omit<ProjectionWrite, "path">;

const SLICE_WRITE = {
  effect: "unchanged",
} satisfies Omit<ProjectionWrite, "path">;

const REMOVED_WRITE = {
  effect: "removed",
} satisfies Omit<ProjectionWrite, "path">;

const RECORDED: ProofWrites = [
  {
    kind: "file-replaced",
    path: absoluteRootOf("/repo/disciplines.eslint.mjs"),
    original: "export default [];\n",
  },
];

const createFound = (paths: {
  readonly disciplinesEslintMjs: RepoPath;
  readonly eslintConfigMjs: RepoPath;
}) => {
  const found: readonly VersionOneProjection[] = [
    {
      projection: paths.disciplinesEslintMjs,
      teamConfigs: [{ file: paths.eslintConfigMjs, text: "config" }],
    },
  ];
  return found;
};

const sourcesOver = (request: {
  readonly writes: readonly ProjectionWrite[];
  readonly found: readonly VersionOneProjection[];
}): VersionOneProjectionSources => ({
  writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(RECORDED),
  project: vi
    .fn<VersionOneProjectionSources["project"]>()
    .mockResolvedValue({ outcome: "ok", value: request.writes }),
  teamConfigsOf: vi
    .fn<VersionOneProjectionSources["teamConfigsOf"]>()
    .mockReturnValue({ outcome: "ok", value: request.found }),
});

describe("versionOneProjectionsOver", () => {
  it("takes the projections from the files version 1 left unchanged and removed nothing", async () => {
    const paths = everyOk({
      entries: [DISCIPLINES_ESLINT_MJS, ESLINT_CONFIG_MJS, A_DISCIPLINES_ESLINT_MJS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [disciplinesEslintMjs, eslintConfigMjs, aDisciplinesEslintMjs] = paths.value;

    const found = createFound({ disciplinesEslintMjs, eslintConfigMjs });

    const sources = sourcesOver({
      found,
      writes: [
        { ...ROOT_WRITE, path: disciplinesEslintMjs },
        { ...SLICE_WRITE, path: aDisciplinesEslintMjs },
      ],
    });
    const reading = await versionOneProjectionsOver(sources)();

    expect(reading).toEqual({
      written: RECORDED,
      removed: [],
      outcome: { outcome: "ok", value: found },
    });
    expect(vi.mocked(sources.teamConfigsOf).mock.calls).toEqual([
      [{ projections: ["disciplines.eslint.mjs", "packages/a/disciplines.eslint.mjs"] }],
    ]);
  });

  it("names a slice version 1 removed, and does not list it as a projection", async () => {
    const paths = everyOk({
      entries: [DISCIPLINES_ESLINT_MJS, ESLINT_CONFIG_MJS, GONE_DISCIPLINES_ESLINT_MJS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [disciplinesEslintMjs, eslintConfigMjs, goneDisciplinesEslintMjs] = paths.value;

    const found = createFound({ disciplinesEslintMjs, eslintConfigMjs });

    const sources = sourcesOver({
      found,
      writes: [
        { ...ROOT_WRITE, path: disciplinesEslintMjs },
        { ...REMOVED_WRITE, path: goneDisciplinesEslintMjs },
      ],
    });
    const reading = await versionOneProjectionsOver(sources)();

    expect(reading).toEqual({
      written: RECORDED,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: found },
    });
    expect(vi.mocked(sources.teamConfigsOf).mock.calls).toEqual([
      [{ projections: ["disciplines.eslint.mjs"] }],
    ]);
  });

  it("takes the projections from the files version 1 rewrote or created as from those it left unchanged, naming what it recorded writing", async () => {
    const paths = everyOk({
      entries: [
        DISCIPLINES_ESLINT_MJS,
        ESLINT_CONFIG_MJS,
        A_DISCIPLINES_ESLINT_MJS,
        GONE_DISCIPLINES_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [disciplinesEslintMjs, eslintConfigMjs, aDisciplinesEslintMjs, goneDisciplinesEslintMjs] =
      paths.value;

    const found = createFound({ disciplinesEslintMjs, eslintConfigMjs });

    const sources = sourcesOver({
      found,
      writes: [
        { ...ROOT_WRITE, path: disciplinesEslintMjs, effect: "written" },
        { ...SLICE_WRITE, path: aDisciplinesEslintMjs },
        { ...REMOVED_WRITE, path: goneDisciplinesEslintMjs },
      ],
    });

    const reading = await versionOneProjectionsOver(sources)();

    expect(reading).toEqual({
      written: RECORDED,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: found },
    });
    expect(vi.mocked(sources.teamConfigsOf).mock.calls).toEqual([
      [{ projections: ["disciplines.eslint.mjs", "packages/a/disciplines.eslint.mjs"] }],
    ]);
  });

  it("refuses naming each slice version 1 left in place, and still reports what it removed", async () => {
    const paths = everyOk({
      entries: [
        "old/disciplines.eslint.mjs",
        DISCIPLINES_ESLINT_MJS,
        GONE_DISCIPLINES_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [oldDisciplinesEslintMjs, disciplinesEslintMjs, goneDisciplinesEslintMjs] = paths.value;

    const sources = sourcesOver({
      found: [],
      writes: [
        { ...ROOT_WRITE, path: disciplinesEslintMjs },
        { path: oldDisciplinesEslintMjs, effect: "left-in-place" },
        { ...REMOVED_WRITE, path: goneDisciplinesEslintMjs },
      ],
    });
    const reading = await versionOneProjectionsOver(sources)();

    expect(reading).toEqual({
      written: RECORDED,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: {
        outcome: "failed",
        error: { kind: "slice-left-in-place", files: ["old/disciplines.eslint.mjs"] },
      },
    });
    expect(sources.teamConfigsOf).not.toHaveBeenCalled();
  });

  it("refuses with the team config refusal, still reporting what version 1 removed", async () => {
    const paths = everyOk({
      entries: ["disciplines.eslint.mjs", GONE_DISCIPLINES_ESLINT_MJS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [disciplinesEslintMjs, goneDisciplinesEslintMjs] = paths.value;

    const sources: VersionOneProjectionSources = {
      writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(RECORDED),
      project: vi.fn<VersionOneProjectionSources["project"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          { ...ROOT_WRITE, path: disciplinesEslintMjs },
          { ...REMOVED_WRITE, path: goneDisciplinesEslintMjs },
        ],
      }),
      teamConfigsOf: vi.fn<VersionOneProjectionSources["teamConfigsOf"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "no-file-imports-projection",
          projection: disciplinesEslintMjs,
        },
      }),
    };
    const reading = await versionOneProjectionsOver(sources)();

    expect(reading).toEqual({
      written: RECORDED,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: {
        outcome: "failed",
        error: {
          kind: "team-config-refused",
          refusal: { kind: "no-file-imports-projection", projection: "disciplines.eslint.mjs" },
        },
      },
    });
  });

  it("refuses with the detail when version 1's project fails, removing nothing", async () => {
    const sources: VersionOneProjectionSources = {
      writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(RECORDED),
      project: vi
        .fn<VersionOneProjectionSources["project"]>()
        .mockResolvedValue({ outcome: "failed", error: { detail: "disk full" } }),
      teamConfigsOf: vi.fn<VersionOneProjectionSources["teamConfigsOf"]>(),
    };
    const reading = await versionOneProjectionsOver(sources)();

    expect(reading).toEqual({
      written: RECORDED,
      removed: [],
      outcome: { outcome: "failed", error: { kind: "project-failed", detail: "disk full" } },
    });
  });
});
