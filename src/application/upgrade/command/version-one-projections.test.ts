import { assert, describe, expect, it, vi } from "vitest";

import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { LoadFailureDetail } from "../../ports/report/load-failure-detail.ts";
import type { ProofWrites } from "../proof-writes/proof-writes.ts";
import {
  type VersionOneProject,
  versionOneProjectionsOfRepository,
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

const loadFailureDetail: LoadFailureDetail = () => "git-failed git ls-files: not a git repository";

const PROJECTION = "disciplines.eslint.mjs";

const ORPHAN = "old/disciplines.eslint.mjs";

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
  loadFailureDetail,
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

describe("versionOneProjectionsOfRepository", () => {
  it("pairs each unchanged projection prepared for upgrade with the config that imports it", async () => {
    const files = everyOk({ entries: [CONFIG, PROJECTION] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [config, projection] = files.value;
    const roots = everyOk({
      entries: [REPO_ROOT, PROJECTION_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, projectionFile] = roots.value;
    const recorded = createRecorded(projectionFile);
    const project = projecting({ writes: [{ path: projection, effect: "unchanged" }] });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const projections = await versionOneProjectionsOfRepository(
      createProjectionsRequest({
        repoRoot,
        recorded,
        project,
        fileText,
        trackedPaths: [config, projection],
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
    const files = everyOk({ entries: [CONFIG, PROJECTION] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [config, projection] = files.value;
    const roots = everyOk({
      entries: [REPO_ROOT, PROJECTION_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, projectionFile] = roots.value;
    const recorded = createRecorded(projectionFile);
    const project = projecting({ writes: [{ path: projection, effect: "written" }] });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const reading = await versionOneProjectionsOfRepository(
      createProjectionsRequest({
        repoRoot,
        recorded,
        project,
        fileText,
        trackedPaths: [config, projection],
      }),
    )();

    expect(reading).toEqual({
      written: recorded,
      removed: [],
      outcome: { outcome: "ok", value: FOUND },
    });
  });

  it("names the slice version 1's project removed, and lists no projection for it", async () => {
    const files = everyOk({
      entries: [CONFIG, PROJECTION, ORPHAN] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [config, projection, orphan] = files.value;
    const roots = everyOk({
      entries: [REPO_ROOT, PROJECTION_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, projectionFile] = roots.value;
    const recorded = createRecorded(projectionFile);
    const project = projecting({
      writes: [
        { path: projection, effect: "unchanged" },
        { path: orphan, effect: "removed" },
      ],
    });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const projections = await versionOneProjectionsOfRepository(
      createProjectionsRequest({
        repoRoot,
        recorded,
        project,
        fileText,
        trackedPaths: [config, projection],
      }),
    )();

    expect(projections).toEqual({
      written: recorded,
      removed: ["old/disciplines.eslint.mjs"],
      outcome: { outcome: "ok", value: FOUND },
    });
  });

  it("refuses naming the projection when no tracked file imports it", async () => {
    const files = everyOk({ entries: [CONFIG, PROJECTION] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [config, projection] = files.value;
    const roots = everyOk({
      entries: [REPO_ROOT, PROJECTION_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, projectionFile] = roots.value;
    const recorded = createRecorded(projectionFile);
    const project = projecting({ writes: [{ path: projection, effect: "unchanged" }] });
    const fileText = fileTextHolding({ configText: "export default [];\n" });

    const projections = await versionOneProjectionsOfRepository(
      createProjectionsRequest({
        repoRoot,
        recorded,
        project,
        fileText,
        trackedPaths: [config, projection],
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

  it("refuses naming the load failure's detail when version 1's project fails", async () => {
    const files = everyOk({ entries: [CONFIG, PROJECTION] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [config, projection] = files.value;
    const roots = everyOk({
      entries: [REPO_ROOT, PROJECTION_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, projectionFile] = roots.value;
    const recorded = createRecorded(projectionFile);
    const failure: LoadFailure = {
      kind: "git-failed",
      detail: "git ls-files: not a git repository",
    };
    const project = vi
      .fn<VersionOneProject>()
      .mockResolvedValue({ outcome: "failed", error: failure });
    const fileText = fileTextHolding({ configText: CONFIG_TEXT });

    const projections = await versionOneProjectionsOfRepository(
      createProjectionsRequest({
        repoRoot,
        recorded,
        project,
        fileText,
        trackedPaths: [config, projection],
      }),
    )();

    expect(projections).toEqual({
      written: recorded,
      removed: [],
      outcome: {
        outcome: "failed",
        error: { kind: "project-failed", detail: "git-failed git ls-files: not a git repository" },
      },
    });
  });
});
