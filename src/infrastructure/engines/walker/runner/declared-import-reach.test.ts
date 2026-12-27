import { assert, describe, expect, it, vi } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import type { ResolvedModule } from "../../../../domain/repository/import-target.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import {
  createDeclaredTargets,
  createImportReach,
  mapBindingToReach,
} from "./declared-import-reach.ts";
import type { ReadResolvedModule } from "./import-targets.ts";
import { textsDisk } from "./pieces/walker-disk.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapBindingToReach", () => {
  it.each([
    { edition: "1", reach: "relative" },
    { edition: "2", reach: "declared" },
    { edition: "3", reach: "declared" },
  ] as const)("reads edition $edition's imports by $reach reach", ({ edition, reach }) => {
    const written = createEdition(edition);
    assert(written.outcome === "ok");
    const binding = {
      address: "fixture-outside-a-test#fixture-imports",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/fixture-outside-a-test/fixture-imports",
      settingValues: {},
      settings: { module: "fixture-imports.ts" },
      conventions: ["fixtures"],
      edition: written.value,
    } as const;

    const reaching = mapBindingToReach({ binding, introducedIn: "2" });

    expect(reaching).toEqual({ binding, reach });
  });
});

describe("createImportReach", () => {
  it("reads only relative specifiers at relative reach", () => {
    const file = createRepoPath("src/basket/order.ts");
    assert(file.outcome === "ok");
    const readResolvedModule = vi.fn<ReadResolvedModule>();

    const reach = createImportReach({
      declaredTargets: { readOwnPackages: () => [], readResolvedModule },
      file: file.value,
      specifier: "@fixtures/large-order",
      form: "import-from",
      reach: "relative",
      mapFileToHolding: () => "unheld",
    });

    expect({ reach, resolved: readResolvedModule.mock.calls }).toEqual({
      reach: { reach: "relative" },
      resolved: [],
    });
  });

  it("resolves the importing file's specifier in its form, and holds files as the piece says, at declared reach", () => {
    const paths = everyOk({
      entries: ["src/basket/order.ts", "src/basket/fixtures/large-order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, fixture] = paths.value;
    const resolvedModule: ResolvedModule = { resolved: "file", file: fixture };
    const readResolvedModule = vi.fn<ReadResolvedModule>().mockReturnValue(resolvedModule);
    const ownPackages = [{ name: "@acme/order-fixtures", manifest: fixture }];
    const mapFileToHolding = vi
      .fn<(request: { readonly file: typeof fixture }) => "held" | "unheld">()
      .mockReturnValue("held");

    const reach = createImportReach({
      declaredTargets: { readOwnPackages: () => ownPackages, readResolvedModule },
      file,
      specifier: "@fixtures/large-order",
      form: "require-call",
      reach: "declared",
      mapFileToHolding,
    });
    assert(reach.reach === "declared");
    const read = {
      packages: reach.readOwnPackages(),
      resolved: reach.readResolvedModule(),
      holding: reach.mapFileToHolding({ file: fixture }),
    };

    expect({ read, resolving: readResolvedModule.mock.calls }).toEqual({
      read: { packages: ownPackages, resolved: resolvedModule, holding: "held" },
      resolving: [[{ file, specifier: "@fixtures/large-order", form: "require-call" }]],
    });
  });
});

describe("createDeclaredTargets", () => {
  it("keeps the workspace's own packages, read from tracked and unchecked files and no other manifest, for every later import", () => {
    const paths = everyOk({
      entries: [
        "package.json",
        "packages/orders/package.json",
        "packages/fixtures/package.json",
        "test/fixtures/vue/package.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [root, orders, fixtures, fakeVue] = paths.value;
    const disk = textsDisk({
      root: "/repo",
      texts: {
        "package.json": '{ "workspaces": ["packages/*"] }',
        "packages/orders/package.json": '{ "name": "@acme/orders" }',
        "packages/fixtures/package.json": '{ "name": "@acme/fixtures" }',
        "test/fixtures/vue/package.json": '{ "name": "vue" }',
      },
    });
    const targets = createDeclaredTargets({
      repository: {
        files: [orders, fakeVue],
        readPresence: () => "present",
        disk,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      uncheckedFiles: [root, fixtures],
    });

    const first = targets.readOwnPackages();
    const second = targets.readOwnPackages();

    expect(first).toEqual([
      { name: "@acme/orders", manifest: orders },
      { name: "@acme/fixtures", manifest: fixtures },
    ]);
    expect(second).toBe(first);
  });

  it("resolves an alias under the repository's tsconfig", () => {
    const paths = everyOk({
      entries: [
        "tsconfig.json",
        "src/basket/order.ts",
        "src/basket/fixtures/large-order.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [tsconfig, order, fixture] = paths.value;
    const targets = createDeclaredTargets({
      repository: {
        files: [tsconfig, order, fixture],
        readPresence: () => "present",
        disk: textsDisk({
          root: "/repo",
          texts: {
            "tsconfig.json":
              '{ "compilerOptions": { "paths": { "@fixtures/*": ["./src/basket/fixtures/*"] } } }',
            "src/basket/order.ts": 'import { largeOrder } from "@fixtures/large-order";\n',
            "src/basket/fixtures/large-order.ts": "export const largeOrder = [];\n",
          },
        }),
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      uncheckedFiles: [],
    });

    const resolved = targets.readResolvedModule({
      file: order,
      specifier: "@fixtures/large-order",
      form: "import-from",
    });

    expect(resolved).toEqual({ resolved: "file", file: fixture });
  });
});
