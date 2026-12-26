import { assert, describe, expect, it, vi } from "vitest";

import { everyOk } from "../settings/every-ok.ts";
import {
  type ImportReach,
  mapImportToRepoPath,
  type OwnPackage,
  type ResolvedModule,
} from "./import-target.ts";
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
      reach: { reach: "relative" },
    });

    expect(named).toBe(target);
  });

  it.each(["node:fs", "zod", "@scope/name", "../../../outside.ts"])(
    "names no file for %s",
    (specifier) => {
      const importer = createRepoPath("src/domain/order.ts");
      assert(importer.outcome === "ok");

      const named = mapImportToRepoPath({
        importer: importer.value,
        specifier,
        files: new Set(),
        reach: { reach: "relative" },
      });

      expect(named).toBeUndefined();
    },
  );

  it.each([
    {
      name: "a # import, at the file TypeScript resolves it to",
      specifier: "#orders",
      files: ["src/orders/orders.ts"],
      resolved: "src/orders/orders.ts",
      target: "src/orders/orders.ts",
      holding: "unheld",
    },
    {
      name: "a tsconfig paths alias, at the file TypeScript resolves it to",
      specifier: "@app/orders",
      files: ["src/orders/orders.ts"],
      resolved: "src/orders/orders.ts",
      target: "src/orders/orders.ts",
      holding: "unheld",
    },
    {
      name: "a workspace package, at the source file TypeScript resolves it to",
      specifier: "@acme/core/orders",
      files: ["packages/core/package.json", "packages/core/src/orders.ts"],
      resolved: "packages/core/src/orders.ts",
      target: "packages/core/src/orders.ts",
      holding: "unheld",
    },
    {
      name: "a workspace package resolved to an untracked build, at its nearest package.json",
      specifier: "@acme/core",
      files: ["packages/core/package.json", "packages/package.json"],
      resolved: "packages/core/dist/index.d.ts",
      target: "packages/core/package.json",
      holding: "unheld",
    },
    {
      name: "an untracked file a layer holds, at that file, though a package holds its folder",
      specifier: "@acme/core/gen-out/client",
      files: ["packages/core/package.json"],
      resolved: "packages/core/gen-out/client.ts",
      target: "packages/core/gen-out/client.ts",
      holding: "held",
    },
    {
      name: "an untracked file no package holds, at that file",
      specifier: "#generated",
      files: [],
      resolved: "tools/out/generated.ts",
      target: "tools/out/generated.ts",
      holding: "unheld",
    },
    {
      name: "a tracked file under node_modules, at no file",
      specifier: "vendored",
      files: ["node_modules/vendored/index.ts"],
      resolved: "node_modules/vendored/index.ts",
      target: undefined,
      holding: "unheld",
    },
  ] as const)(
    "names, at the declared reach, $name",
    ({ specifier, files, resolved, target, holding }) => {
      const paths = everyOk({
        entries: [
          "src/domain/order.ts",
          "packages/core/package.json",
          "packages/package.json",
          resolved,
        ] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [importer, coreManifest, packagesManifest, resolvedFile] = paths.value;

      const named = mapImportToRepoPath({
        importer,
        specifier,
        files: new Set(files),
        reach: {
          reach: "declared",
          readOwnPackages: () => [
            { name: "@acme/packages", manifest: packagesManifest },
            { name: "@acme/core", manifest: coreManifest },
          ],
          readResolvedModule: () => ({ resolved: "file", file: resolvedFile }),
          mapFileToHolding: () => holding,
        },
      });

      expect(named).toBe(target);
    },
  );

  it.each([
    {
      name: "a relative import, as the relative reach resolves it",
      specifier: "../infrastructure/git.js",
      resolved: "none",
      target: "src/infrastructure/git.ts",
    },
    {
      name: "a workspace package TypeScript cannot resolve, at its package.json",
      specifier: "@acme/core",
      resolved: "none",
      target: "packages/core/package.json",
    },
    {
      name: "an installed package nothing tracked names, at no file",
      specifier: "zod",
      resolved: "none",
      target: undefined,
    },
    {
      name: "a name two tracked manifests share, at no file",
      specifier: "@acme/twin",
      resolved: "none",
      target: undefined,
    },
    {
      name: "a package resolved outside the repository, at no file, though a tracked fixture shares its name",
      specifier: "fixture-named",
      resolved: "outside",
      target: undefined,
    },
  ] as const)(
    "names, at the declared reach with no file resolved, $name",
    ({ specifier, resolved, target }) => {
      const paths = everyOk({
        entries: [
          "src/domain/order.ts",
          "packages/core/package.json",
          "test/fixtures/app/package.json",
          "twins/a/package.json",
          "twins/b/package.json",
        ] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [importer, coreManifest, fixtureManifest, firstTwin, secondTwin] = paths.value;

      const named = mapImportToRepoPath({
        importer,
        specifier,
        files: new Set(["src/infrastructure/git.ts"]),
        reach: {
          reach: "declared",
          readOwnPackages: () => [
            { name: "@acme/core", manifest: coreManifest },
            { name: "fixture-named", manifest: fixtureManifest },
            { name: "@acme/twin", manifest: firstTwin },
            { name: "@acme/twin", manifest: secondTwin },
          ],
          readResolvedModule: () => ({ resolved }),
          mapFileToHolding: () => "unheld",
        },
      });

      expect(named).toBe(target);
    },
  );

  it("reads neither the packages nor the resolver for a relative import, and no packages for a tracked file", () => {
    const paths = everyOk({
      entries: ["src/domain/order.ts", "src/orders/orders.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [importer, orders] = paths.value;
    const readOwnPackages = vi.fn<() => readonly OwnPackage[]>().mockReturnValue([]);
    const readResolvedModule = vi
      .fn<() => ResolvedModule>()
      .mockReturnValue({ resolved: "file", file: orders });
    const reach: ImportReach = {
      reach: "declared",
      readOwnPackages,
      readResolvedModule,
      mapFileToHolding: () => "unheld",
    };
    const files = new Set(["src/orders/orders.ts"]);

    const relative = mapImportToRepoPath({
      importer,
      specifier: "../orders/orders.ts",
      files,
      reach,
    });
    const declared = mapImportToRepoPath({ importer, specifier: "#orders", files, reach });

    expect([relative, declared]).toEqual([orders, orders]);
    expect(readResolvedModule).toHaveBeenCalledOnce();
    expect(readOwnPackages).not.toHaveBeenCalled();
  });

  it("names no file for a workspace package at the relative reach", () => {
    const importer = createRepoPath("src/domain/order.ts");
    assert(importer.outcome === "ok");

    const named = mapImportToRepoPath({
      importer: importer.value,
      specifier: "@acme/core",
      files: new Set(["packages/core/package.json"]),
      reach: { reach: "relative" },
    });

    expect(named).toBeUndefined();
  });
});
