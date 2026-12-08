import { assert, describe, expect, it } from "vitest";

import { mapImportToRepoPath } from "./import-target.ts";
import { createRepoPath } from "./repo-path.ts";

describe("mapImportToRepoPath", () => {
  it.each([
    { specifier: "../infrastructure/git.ts", files: [], target: "src/infrastructure/git.ts" },
    {
      specifier: "../infrastructure/git.js",
      files: ["src/infrastructure/git.ts"],
      target: "src/infrastructure/git.ts",
    },
    {
      specifier: "../infrastructure/git",
      files: ["src/infrastructure/git.ts"],
      target: "src/infrastructure/git.ts",
    },
    {
      specifier: "../infrastructure",
      files: ["src/infrastructure/index.ts"],
      target: "src/infrastructure/index.ts",
    },
    {
      specifier: "../infrastructure/view.js",
      files: ["src/infrastructure/view.tsx"],
      target: "src/infrastructure/view.tsx",
    },
    {
      specifier: "../infrastructure/view.jsx",
      files: ["src/infrastructure/view.tsx"],
      target: "src/infrastructure/view.tsx",
    },
    {
      specifier: "../infrastructure/git.mjs",
      files: ["src/infrastructure/git.mts"],
      target: "src/infrastructure/git.mts",
    },
    {
      specifier: "../infrastructure/git.cjs",
      files: ["src/infrastructure/git.cts"],
      target: "src/infrastructure/git.cts",
    },
    {
      specifier: "../infrastructure/view",
      files: ["src/infrastructure/view.tsx"],
      target: "src/infrastructure/view.tsx",
    },
    {
      specifier: "../infrastructure/globals",
      files: ["src/infrastructure/globals.d.ts"],
      target: "src/infrastructure/globals.d.ts",
    },
    {
      specifier: "../infrastructure/views",
      files: ["src/infrastructure/views/index.tsx"],
      target: "src/infrastructure/views/index.tsx",
    },
    { specifier: "./value.ts", files: [], target: "src/domain/value.ts" },
    { specifier: "../infrastructure/git", files: [], target: "src/infrastructure/git" },
  ])("names $target for $specifier", ({ specifier, files, target }) => {
    const importer = createRepoPath("src/domain/order.ts");
    assert(importer.outcome === "ok");

    const named = mapImportToRepoPath({
      importer: importer.value,
      specifier,
      files: new Set(files),
    });

    expect(named).toBe(target);
  });

  it.each(["node:fs", "zod", "@scope/name", "../../../outside.ts"])(
    "names no file for %s",
    (specifier) => {
      const importer = createRepoPath("src/domain/order.ts");
      assert(importer.outcome === "ok");

      const named = mapImportToRepoPath({ importer: importer.value, specifier, files: new Set() });

      expect(named).toBeUndefined();
    },
  );
});
