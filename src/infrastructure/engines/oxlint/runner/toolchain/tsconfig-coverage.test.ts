import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { mapFilesToTsconfigs } from "./tsconfig-coverage.ts";
import type { ReadTsconfig, Tsconfig } from "./typescript-compiler.ts";

const REPO_ROOT = absolutePathSchema.parse("/repo");

describe("mapFilesToTsconfigs", () => {
  it("gives each file the nearest tsconfig that covers it, and leaves out a file none covers", () => {
    const paths = everyOk({
      entries: ["packages/web/src/a.ts", "packages/web/b.config.ts", "tools/c.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [nearest, above] = paths.value;
    const tsconfigs = new Map<string, Tsconfig>([
      [
        "/repo/tsconfig.json",
        {
          files: new Set(["/repo/packages/web/src/a.ts", "/repo/packages/web/b.config.ts"]),
          references: [],
        },
      ],
      [
        "/repo/packages/web/tsconfig.json",
        { files: new Set(["/repo/packages/web/src/a.ts"]), references: [] },
      ],
    ]);

    const covering = mapFilesToTsconfigs({
      repoRoot: REPO_ROOT,
      files: paths.value,
      readTsconfig: ({ path }) => tsconfigs.get(path),
    });

    expect([...covering]).toEqual([
      [nearest, "packages/web/tsconfig.json"],
      [above, "tsconfig.json"],
    ]);
  });

  it("follows references inside the repository, once each, and none outside it", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const readTsconfig = vi
      .fn<ReadTsconfig>()
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce({
        files: new Set(),
        references: ["/repo/tsconfig.app.json", "/elsewhere/tsconfig.json"],
      })
      .mockReturnValueOnce({
        files: new Set(["/repo/src/a.ts"]),
        references: ["/repo/tsconfig.json"],
      });

    const covering = mapFilesToTsconfigs({
      repoRoot: REPO_ROOT,
      files: [file.value],
      readTsconfig,
    });

    expect({ covering: [...covering], reads: readTsconfig.mock.calls }).toEqual({
      covering: [[file.value, "tsconfig.app.json"]],
      reads: [
        [{ path: "/repo/src/tsconfig.json" }],
        [{ path: "/repo/src/jsconfig.json" }],
        [{ path: "/repo/tsconfig.json" }],
        [{ path: "/repo/tsconfig.app.json" }],
        [{ path: "/repo/jsconfig.json" }],
      ],
    });
  });

  it("matches the slashed paths TypeScript lists to a Windows root, through a reference", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const tsconfigs = new Map<string, Tsconfig>([
      [
        "C:/work/repo/tsconfig.json",
        { files: new Set(), references: ["C:/work/repo/tsconfig.app.json"] },
      ],
      [
        "C:/work/repo/tsconfig.app.json",
        { files: new Set(["C:/work/repo/src/a.ts"]), references: [] },
      ],
    ]);

    const covering = mapFilesToTsconfigs({
      repoRoot: absolutePathSchema.parse(String.raw`C:\work\repo`),
      files: [file.value],
      readTsconfig: ({ path }) => tsconfigs.get(path),
    });

    expect([...covering]).toEqual([[file.value, "tsconfig.app.json"]]);
  });

  it("gives a file the config itself before one the config refers to", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const files = new Set(["/repo/src/a.ts"]);
    const tsconfigs = new Map<string, Tsconfig>([
      ["/repo/tsconfig.json", { files, references: ["/repo/tsconfig.app.json"] }],
      ["/repo/tsconfig.app.json", { files, references: [] }],
    ]);

    const covering = mapFilesToTsconfigs({
      repoRoot: REPO_ROOT,
      files: [file.value],
      readTsconfig: ({ path }) => tsconfigs.get(path),
    });

    expect([...covering]).toEqual([[file.value, "tsconfig.json"]]);
  });

  it("gives a file a nearer jsconfig before a tsconfig above it", () => {
    const file = createRepoPath("web/a.ts");
    assert(file.outcome === "ok");
    const covers = { files: new Set(["/repo/web/a.ts"]), references: [] };
    const configs = new Map<string, Tsconfig>([
      ["/repo/tsconfig.json", covers],
      ["/repo/web/jsconfig.json", covers],
    ]);

    const covering = mapFilesToTsconfigs({
      repoRoot: REPO_ROOT,
      files: [file.value],
      readTsconfig: ({ path }) => configs.get(path),
    });

    expect([...covering]).toEqual([[file.value, "web/jsconfig.json"]]);
  });
});
