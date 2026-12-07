import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import type { ProofWrites } from "../proof-writes/proof-writes.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";
import {
  type VersionOneProjectionSources,
  versionOneProjectionsOver,
} from "./version-one-projections-reading.ts";

const ROOT_WRITE: ProjectionWrite = {
  path: repoPathOf("disciplines.eslint.mjs"),
  effect: "unchanged",
};

const SLICE_WRITE: ProjectionWrite = {
  path: repoPathOf("packages/a/disciplines.eslint.mjs"),
  effect: "unchanged",
};

const REMOVED_WRITE: ProjectionWrite = {
  path: repoPathOf("gone/disciplines.eslint.mjs"),
  effect: "removed",
};

const PROJECTION_FILE = "/repo/disciplines.eslint.mjs";

const createRecorded = (path: AbsolutePath): ProofWrites => [
  {
    kind: "file-replaced",
    path,
    original: "export default [];\n",
  },
];

const FOUND: readonly VersionOneProjection[] = [
  {
    projection: repoPathOf("disciplines.eslint.mjs"),
    teamConfigs: [{ file: repoPathOf("eslint.config.mjs"), text: "config" }],
  },
];

const createProjectionSources = (request: {
  readonly writes: readonly ProjectionWrite[];
  readonly recorded: ProofWrites;
}): VersionOneProjectionSources => ({
  writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(request.recorded),
  project: vi
    .fn<VersionOneProjectionSources["project"]>()
    .mockResolvedValue({ outcome: "ok", value: request.writes }),
  teamConfigsOf: vi
    .fn<VersionOneProjectionSources["teamConfigsOf"]>()
    .mockReturnValue({ outcome: "ok", value: FOUND }),
});

describe("versionOneProjectionsOver", () => {
  it("takes the projections from the files version 1 left unchanged and removed nothing", async () => {
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources = createProjectionSources({ writes: [ROOT_WRITE, SLICE_WRITE], recorded });

    const projections = await versionOneProjectionsOver(sources)();

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: { outcome: "ok", value: FOUND },
    });

    expect(vi.mocked(sources.teamConfigsOf).mock.calls).toEqual([
      [{ projections: ["disciplines.eslint.mjs", "packages/a/disciplines.eslint.mjs"] }],
    ]);
  });

  it("names a slice version 1 removed, and does not list it as a projection", async () => {
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources = createProjectionSources({ writes: [ROOT_WRITE, REMOVED_WRITE], recorded });

    const projections = await versionOneProjectionsOver(sources)();

    expect(projections).toEqual({
      written: recorded,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: FOUND },
    });

    expect(vi.mocked(sources.teamConfigsOf).mock.calls).toEqual([
      [{ projections: ["disciplines.eslint.mjs"] }],
    ]);
  });

  it("takes the projections from the files version 1 rewrote or created as from those it left unchanged, naming what it recorded writing", async () => {
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources = createProjectionSources({
      recorded,
      writes: [{ ...ROOT_WRITE, effect: "written" }, SLICE_WRITE, REMOVED_WRITE],
    });

    const reading = await versionOneProjectionsOver(sources)();

    expect(reading).toEqual({
      written: recorded,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: FOUND },
    });

    expect(vi.mocked(sources.teamConfigsOf).mock.calls).toEqual([
      [{ projections: ["disciplines.eslint.mjs", "packages/a/disciplines.eslint.mjs"] }],
    ]);
  });

  it("refuses naming each slice version 1 left in place, and still reports what it removed", async () => {
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources = createProjectionSources({
      recorded,
      writes: [
        ROOT_WRITE,
        { path: repoPathOf("old/disciplines.eslint.mjs"), effect: "left-in-place" },
        REMOVED_WRITE,
      ],
    });

    const projections = await versionOneProjectionsOver(sources)();

    expect(projections).toEqual({
      written: recorded,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: {
        outcome: "failed",
        error: { kind: "slice-left-in-place", files: ["old/disciplines.eslint.mjs"] },
      },
    });
    expect(sources.teamConfigsOf).not.toHaveBeenCalled();
  });

  it("refuses with the team config refusal, still reporting what version 1 removed", async () => {
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources: VersionOneProjectionSources = {
      writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(recorded),
      project: vi
        .fn<VersionOneProjectionSources["project"]>()
        .mockResolvedValue({ outcome: "ok", value: [ROOT_WRITE, REMOVED_WRITE] }),
      teamConfigsOf: vi.fn<VersionOneProjectionSources["teamConfigsOf"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "no-file-imports-projection",
          projection: repoPathOf("disciplines.eslint.mjs"),
        },
      }),
    };

    const projections = await versionOneProjectionsOver(sources)();

    expect(projections).toEqual({
      written: recorded,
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
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources: VersionOneProjectionSources = {
      writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(recorded),
      project: vi
        .fn<VersionOneProjectionSources["project"]>()
        .mockResolvedValue({ outcome: "failed", error: { detail: "disk full" } }),
      teamConfigsOf: vi.fn<VersionOneProjectionSources["teamConfigsOf"]>(),
    };

    const projections = await versionOneProjectionsOver(sources)();

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: { outcome: "failed", error: { kind: "project-failed", detail: "disk full" } },
    });
  });
});
