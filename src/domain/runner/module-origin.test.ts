import { assert, describe, expect, it, vi } from "vitest";

import type { RepoPath } from "../repository/repo-path-types.ts";
import { createRepoPath } from "../repository/repo-path.ts";
import { mapSpecifierToModuleOrigin } from "./module-origin.ts";

describe("mapSpecifierToModuleOrigin", () => {
  it.each([
    { name: "a relative path", specifier: "./orders.ts" },
    { name: "a relative path above the file", specifier: "../orders.ts" },
    { name: "a # import", specifier: "#orders" },
    { name: "a tracked package's name", specifier: "@acme/orders" },
    { name: "a subpath of a tracked package", specifier: "@acme/orders/client" },
  ])("places $name as own without reading an alias", ({ specifier }) => {
    const readAliasTarget = vi.fn<() => RepoPath | undefined>().mockReturnValue(undefined);

    const origin = mapSpecifierToModuleOrigin({
      specifier,
      ownPackageNames: ["@acme/orders"],
      readAliasTarget,
    });

    expect({ origin, reads: readAliasTarget.mock.calls }).toEqual({ origin: "own", reads: [] });
  });

  it.each([
    { name: "a repository file", text: "src/orders.ts", expected: "own" },
    { name: "a file named like the packages folder", text: "src/node_modules.ts", expected: "own" },
    { name: "an installed package", text: "node_modules/hono/index.ts", expected: "outside" },
    {
      name: "a package installed in a workspace folder",
      text: "packages/web/node_modules/hono/index.ts",
      expected: "outside",
    },
  ] as const)("places an alias whose target is $name as $expected", ({ text, expected }) => {
    const target = createRepoPath(text);
    assert(target.outcome === "ok");
    const readAliasTarget = vi.fn<() => RepoPath | undefined>().mockReturnValue(target.value);

    const origin = mapSpecifierToModuleOrigin({
      specifier: "@/orders",
      ownPackageNames: ["@acme/orders"],
      readAliasTarget,
    });

    expect(origin).toBe(expected);
  });

  it("places a package nothing in the repository declares as outside", () => {
    const readAliasTarget = vi.fn<() => RepoPath | undefined>().mockReturnValue(undefined);

    const origin = mapSpecifierToModuleOrigin({
      specifier: "hono",
      ownPackageNames: ["@acme/orders"],
      readAliasTarget,
    });

    expect(origin).toBe("outside");
  });
});
