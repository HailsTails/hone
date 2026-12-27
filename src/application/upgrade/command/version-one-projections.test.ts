import { assert, describe, expect, it, vi } from "vitest";

import type { VersionOneProjectionFailure } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { ProofWrites } from "../proof-writes/proof-writes.ts";
import {
  type VersionOneProject,
  createRepositoryVersionOneProjections,
} from "./version-one-projections.ts";

const REPO_ROOT = "/repo";

const path: PathPort = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/eslint.config.mjs"),
  joinRepository: vi.fn<PathPort["joinRepository"]>(),
  relative: vi.fn<PathPort["relative"]>(),
  directoryOf: vi.fn<PathPort["directoryOf"]>(),
  repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
  resolve: vi.fn<PathPort["resolve"]>(),
  fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
};

const PROJECTION = "disciplines.eslint.mjs";

const CONFIG = "eslint.config.mjs";

const CONFIG_TEXT =
  'import projection from "./disciplines.eslint.mjs";\nexport default [...projection];\n';

const fileTextHolding = (request: { readonly configText: string }): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.configText }),
  exists: vi.fn<FileTextPort["exists"]>(),
  write: vi.fn<FileTextPort["write"]>(),
});

const PROJECTION_FILE = "/repo/disciplines.eslint.mjs";

const createRecorded = (path: AbsolutePath): ProofWrites => [{ kind: "file-created", path }];

const createProjectionsRequest = (request: {
  readonly repoRoot: AbsolutePath;
  readonly recorded: ProofWrites;
  readonly project: VersionOneProject;
  readonly fileText: FileTextPort;
  readonly trackedPaths: readonly RepoPath[];
}) => ({
  project: request.project,
  writes: () => request.recorded,
  fileText: request.fileText,
  path,
  repoRoot: request.repoRoot,
  trackedPaths: request.trackedPaths,
});

const projecting = (request: { readonly writes: readonly ProjectionWrite[] }) =>
  vi.fn<VersionOneProject>().mockResolvedValue({ outcome: "ok", value: request.writes });

const FOUND = [
  {
    projection: "disciplines.eslint.mjs",
    teamConfigs: [{ file: "eslint.config.mjs", text: CONFIG_TEXT }],
  },
];

describe("createRepositoryVersionOneProjections", () => {
  it("pairs each unchanged projection prepared for upgrade with the config that imports it", async () => {
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const project = projecting({ writes: [{ path: projection.value, effect: "unchanged" }] });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const projections = await createRepositoryVersionOneProjections(
      createProjectionsRequest({
        repoRoot: repoRoot.value,
        recorded,
        project,
        fileText,
        trackedPaths: [config.value, projection.value],
      }),
    )();

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: { outcome: "ok", value: FOUND },
    });
    expect(project).toHaveBeenCalledExactlyOnceWith();
  });

  it("pairs a projection version 1's project created with the config that imports it", async () => {
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const project = projecting({ writes: [{ path: projection.value, effect: "written" }] });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const reading = await createRepositoryVersionOneProjections(
      createProjectionsRequest({
        repoRoot: repoRoot.value,
        recorded,
        project,
        fileText,
        trackedPaths: [config.value, projection.value],
      }),
    )();

    expect(reading).toEqual({
      written: recorded,
      removed: [],
      outcome: { outcome: "ok", value: FOUND },
    });
  });

  it("names the slice version 1's project removed, and lists no projection for it", async () => {
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const project = projecting({
      writes: [
        { path: projection.value, effect: "unchanged" },
        { path: orphan.value, effect: "removed" },
      ],
    });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const projections = await createRepositoryVersionOneProjections(
      createProjectionsRequest({
        repoRoot: repoRoot.value,
        recorded,
        project,
        fileText,
        trackedPaths: [config.value, projection.value, orphan.value],
      }),
    )();
    const reads = vi.mocked(fileText.read).mock.calls;

    expect(projections).toEqual({
      written: recorded,
      removed: ["old/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: FOUND },
    });
    expect(reads).toEqual([[{ path: "/repo/eslint.config.mjs" }]]);
  });

  it("refuses naming the projection when no tracked file imports it", async () => {
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const project = projecting({ writes: [{ path: projection.value, effect: "unchanged" }] });
    const fileText = fileTextHolding({ configText: "export default [];\n" });

    const projections = await createRepositoryVersionOneProjections(
      createProjectionsRequest({
        repoRoot: repoRoot.value,
        recorded,
        project,
        fileText,
        trackedPaths: [config.value, projection.value],
      }),
    )();

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: {
        outcome: "failed",
        error: {
          kind: "team-config-refused",
          refusal: { kind: "no-file-imports-projection", projection: "disciplines.eslint.mjs" },
        },
      },
    });
  });

  it("refuses with the load failure when version 1's project fails", async () => {
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionFile = createAbsoluteRoot(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recorded = createRecorded(projectionFile.value);
    const failure: VersionOneProjectionFailure = {
      kind: "git-failed",
      detail: {
        kind: "git-failed",
        command: "git ls-files",
        fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
      },
    };
    const project = vi
      .fn<VersionOneProject>()
      .mockResolvedValue({ outcome: "failed", error: failure });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const projections = await createRepositoryVersionOneProjections(
      createProjectionsRequest({
        repoRoot: repoRoot.value,
        recorded,
        project,
        fileText,
        trackedPaths: [config.value, projection.value],
      }),
    )();

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: {
        outcome: "failed",
        error: { kind: "project-failed", failure },
      },
    });
  });
});
