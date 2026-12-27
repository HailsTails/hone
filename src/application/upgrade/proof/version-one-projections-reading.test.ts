import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import type { ProofWrites } from "../proof-writes/proof-writes.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";
import {
  type VersionOneProjectionSources,
  createVersionOneProjectionsReading,
} from "./version-one-projections-reading.ts";

const PROJECTION_FILE = "/repo/disciplines.eslint.mjs";

const createRecorded = (path: AbsolutePath): ProofWrites => [
  {
    kind: "file-replaced",
    path,
    original: "export default [];\n",
  },
];

const createFound = (request: {
  readonly projection: RepoPath;
  readonly config: RepoPath;
}): readonly VersionOneProjection[] => [
  {
    projection: request.projection,
    teamConfigs: [{ file: request.config, text: "config" }],
  },
];

const createProjectionSources = (request: {
  readonly writes: readonly ProjectionWrite[];
  readonly recorded: ProofWrites;
  readonly found: readonly VersionOneProjection[];
}): VersionOneProjectionSources => ({
  writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(request.recorded),
  project: vi
    .fn<VersionOneProjectionSources["project"]>()
    .mockResolvedValue({ outcome: "ok", value: request.writes }),
  findTeamConfigs: vi
    .fn<VersionOneProjectionSources["findTeamConfigs"]>()
    .mockReturnValue({ outcome: "ok", value: request.found }),
});

describe("createVersionOneProjectionsReading", () => {
  it("takes the projections from the files version 1 left unchanged and removed nothing", async () => {
    const root = createRepoPath("disciplines.eslint.mjs");
    assert(root.outcome === "ok");
    const slice = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(slice.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const found = createFound({ projection: root.value, config: config.value });
    const sources = createProjectionSources({
      writes: [
        { path: root.value, effect: "unchanged" },
        { path: slice.value, effect: "unchanged" },
      ],
      recorded,
      found,
    });
    const readProjections = createVersionOneProjectionsReading(sources);

    const projections = await readProjections();
    const configCalls = vi.mocked(sources.findTeamConfigs).mock.calls;

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: { outcome: "ok", value: found },
    });
    expect(configCalls).toEqual([
      [
        {
          projections: ["disciplines.eslint.mjs", "packages/a/disciplines.eslint.mjs"],
          removed: [],
        },
      ],
    ]);
  });

  it("names a slice version 1 removed, and does not list it as a projection", async () => {
    const root = createRepoPath("disciplines.eslint.mjs");
    assert(root.outcome === "ok");
    const removed = createRepoPath("gone/disciplines.eslint.mjs");
    assert(removed.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const found = createFound({ projection: root.value, config: config.value });
    const sources = createProjectionSources({
      writes: [
        { path: root.value, effect: "unchanged" },
        { path: removed.value, effect: "removed" },
      ],
      recorded,
      found,
    });
    const readProjections = createVersionOneProjectionsReading(sources);

    const projections = await readProjections();
    const configCalls = vi.mocked(sources.findTeamConfigs).mock.calls;

    expect(projections).toEqual({
      written: recorded,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: found },
    });
    expect(configCalls).toEqual([
      [{ projections: ["disciplines.eslint.mjs"], removed: ["gone/disciplines.eslint.mjs"] }],
    ]);
  });

  it("takes the projections from the files version 1 rewrote or created as from those it left unchanged, naming what it recorded writing", async () => {
    const root = createRepoPath("disciplines.eslint.mjs");
    assert(root.outcome === "ok");
    const slice = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(slice.outcome === "ok");
    const removed = createRepoPath("gone/disciplines.eslint.mjs");
    assert(removed.outcome === "ok");
    const config = createRepoPath("eslint.config.mjs");
    assert(config.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const found = createFound({ projection: root.value, config: config.value });
    const sources = createProjectionSources({
      recorded,
      found,
      writes: [
        { path: root.value, effect: "written" },
        { path: slice.value, effect: "unchanged" },
        { path: removed.value, effect: "removed" },
      ],
    });
    const readProjections = createVersionOneProjectionsReading(sources);

    const reading = await readProjections();
    const configCalls = vi.mocked(sources.findTeamConfigs).mock.calls;

    expect(reading).toEqual({
      written: recorded,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: found },
    });
    expect(configCalls).toEqual([
      [
        {
          projections: ["disciplines.eslint.mjs", "packages/a/disciplines.eslint.mjs"],
          removed: ["gone/disciplines.eslint.mjs"],
        },
      ],
    ]);
  });

  it("refuses naming each slice version 1 left in place, and still reports what it removed", async () => {
    const root = createRepoPath("disciplines.eslint.mjs");
    assert(root.outcome === "ok");
    const old = createRepoPath("old/disciplines.eslint.mjs");
    assert(old.outcome === "ok");
    const removed = createRepoPath("gone/disciplines.eslint.mjs");
    assert(removed.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources = createProjectionSources({
      recorded,
      found: [],
      writes: [
        { path: root.value, effect: "unchanged" },
        { path: old.value, effect: "left-in-place" },
        { path: removed.value, effect: "removed" },
      ],
    });
    const readProjections = createVersionOneProjectionsReading(sources);

    const projections = await readProjections();

    expect(projections).toEqual({
      written: recorded,
      removed: ["gone/disciplines.eslint.mjs"],
      outcome: {
        outcome: "failed",
        error: { kind: "slice-left-in-place", files: ["old/disciplines.eslint.mjs"] },
      },
    });
    expect(sources.findTeamConfigs).not.toHaveBeenCalled();
  });

  it("refuses with the team config refusal, still reporting what version 1 removed", async () => {
    const root = createRepoPath("disciplines.eslint.mjs");
    assert(root.outcome === "ok");
    const removed = createRepoPath("gone/disciplines.eslint.mjs");
    assert(removed.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const sources: VersionOneProjectionSources = {
      writes: vi.fn<VersionOneProjectionSources["writes"]>().mockReturnValue(recorded),
      project: vi.fn<VersionOneProjectionSources["project"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          { path: root.value, effect: "unchanged" },
          { path: removed.value, effect: "removed" },
        ],
      }),
      findTeamConfigs: vi.fn<VersionOneProjectionSources["findTeamConfigs"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "no-file-imports-projection",
          projection: root.value,
        },
      }),
    };
    const readProjections = createVersionOneProjectionsReading(sources);

    const projections = await readProjections();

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
      project: vi.fn<VersionOneProjectionSources["project"]>().mockResolvedValue({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
      }),
      findTeamConfigs: vi.fn<VersionOneProjectionSources["findTeamConfigs"]>(),
    };
    const readProjections = createVersionOneProjectionsReading(sources);

    const projections = await readProjections();

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: {
        outcome: "failed",
        error: {
          kind: "project-failed",
          failure: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
        },
      },
    });
  });
});
