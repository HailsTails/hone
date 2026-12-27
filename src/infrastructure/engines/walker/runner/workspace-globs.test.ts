import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { textsDisk } from "./pieces/walker-disk.ts";
import { readWorkspaceGlobs } from "./workspace-globs.ts";

describe("readWorkspaceGlobs", () => {
  it.each<{
    readonly name: string;
    readonly files: readonly ("package.json" | "pnpm-workspace.yaml")[];
    readonly texts: Readonly<Record<string, string>>;
    readonly globs: readonly string[];
  }>([
    {
      name: "a package.json workspaces list",
      files: ["package.json"],
      texts: { "package.json": '{ "workspaces": ["packages/*", "!packages/legacy"] }' },
      globs: ["packages/*", "!packages/legacy"],
    },
    {
      name: "a package.json workspaces object's packages",
      files: ["package.json"],
      texts: { "package.json": '{ "workspaces": { "packages": ["apps/*"], "nohoist": ["x"] } }' },
      globs: ["apps/*"],
    },
    {
      name: "a pnpm-workspace.yaml packages list, after the package.json's",
      files: ["package.json", "pnpm-workspace.yaml"],
      texts: {
        "package.json": '{ "workspaces": ["tools/*"] }',
        "pnpm-workspace.yaml": "packages:\n  - packages/*\n  - '!packages/legacy'\n",
      },
      globs: ["tools/*", "packages/*", "!packages/legacy"],
    },
    {
      name: "nothing from a manifest with no workspaces or an unparseable pnpm-workspace.yaml",
      files: ["package.json", "pnpm-workspace.yaml"],
      texts: {
        "package.json": '{ "name": "app" }',
        "pnpm-workspace.yaml": "packages:\n  - a/*\n  - 'b\n",
      },
      globs: [],
    },
    {
      name: "nothing from an unparseable package.json",
      files: ["package.json"],
      texts: { "package.json": '{ "workspaces": [' },
      globs: [],
    },
    {
      name: "nothing from declarations it cannot read",
      files: ["package.json", "pnpm-workspace.yaml"],
      texts: {},
      globs: [],
    },
  ])("reads $name", ({ files, texts, globs }) => {
    const paths = everyOk({ entries: files, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const disk = textsDisk({ root: "/repo", texts });

    const read = readWorkspaceGlobs({ disk, files: paths.value });

    expect(read).toEqual(globs);
  });

  it("reads no declaration the repository does not hold at its root", () => {
    const paths = everyOk({
      entries: ["packages/app/package.json", "packages/app/pnpm-workspace.yaml"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const disk = textsDisk({
      root: "/repo",
      texts: {
        "packages/app/package.json": '{ "workspaces": ["lib/*"] }',
        "packages/app/pnpm-workspace.yaml": "packages:\n  - lib/*\n",
      },
    });

    const read = readWorkspaceGlobs({ disk, files: paths.value });

    expect(read).toEqual([]);
  });
});
