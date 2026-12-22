import { describe, expect, it } from "vitest";

import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { mapFileToLayeredScript, mapImportToTarget } from "./layered-imports.ts";

const DOMAIN_LAYER = {
  name: "domain",
  role: "domain",
  folders: [repoPathSchema.parse("src/domain"), repoPathSchema.parse("packages/core/src/domain")],
  reaches: [],
} as const;

const APPLICATION_LAYER = {
  name: "application",
  role: "application",
  folders: [repoPathSchema.parse("src/application")],
  reaches: ["domain"],
} as const;

describe("mapFileToLayeredScript", () => {
  it.each([
    {
      name: "a script in a layer",
      file: repoPathSchema.parse("src/domain/a.ts"),
      layer: DOMAIN_LAYER,
    },
    {
      name: "a page in a layer",
      file: repoPathSchema.parse("src/domain/guide.md"),
      layer: undefined,
    },
    {
      name: "a declared generated script in a layer",
      file: repoPathSchema.parse("src/domain/client.ts"),
      layer: undefined,
    },
    { name: "a script in no layer", file: repoPathSchema.parse("tools/a.ts"), layer: undefined },
  ])("gives the layer of $name only when it is an authored script", ({ file, layer }) => {
    const read = mapFileToLayeredScript({
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
      generated: [{ files: ["src/domain/client.ts"], outsideParty: "an API client generator" }],
      file,
    });

    expect(read).toBe(layer);
  });
});

describe("mapImportToTarget", () => {
  it("gives a relative specifier's tracked target and the target's layer", () => {
    const file = repoPathSchema.parse("src/application/a.ts");
    const target = repoPathSchema.parse("src/domain/b.ts");

    const read = mapImportToTarget({
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
      generated: [],
      files: new Set([file, target]),
      declaredTargets: {
        readOwnPackages: () => [],
        readResolvedModule: () => ({ resolved: "none" }),
      },
      file,
      specifier: "../domain/b.ts",
      form: "import-from",
      reach: "relative",
    });

    expect(read).toStrictEqual({ target, targetLayer: DOMAIN_LAYER });
  });

  it("gives no target for a package when only relative specifiers reach", () => {
    const file = repoPathSchema.parse("src/application/a.ts");

    const read = mapImportToTarget({
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
      generated: [],
      files: new Set([file]),
      declaredTargets: {
        readOwnPackages: () => [
          { name: "core", manifest: repoPathSchema.parse("packages/core/package.json") },
        ],
        readResolvedModule: () => ({ resolved: "none" }),
      },
      file,
      specifier: "core",
      form: "import-from",
      reach: "relative",
    });

    expect(read).toBeUndefined();
  });

  it.each([
    {
      name: "an untracked file a layer holds, as itself",
      resolved: repoPathSchema.parse("packages/core/src/domain/b.ts"),
      expected: {
        target: repoPathSchema.parse("packages/core/src/domain/b.ts"),
        targetLayer: DOMAIN_LAYER,
      },
    },
    {
      name: "an untracked file no layer holds, as its nearest own package",
      resolved: repoPathSchema.parse("packages/core/dist/b.js"),
      expected: {
        target: repoPathSchema.parse("packages/core/package.json"),
        targetLayer: undefined,
      },
    },
  ])("gives a declared import resolved to $name", ({ resolved, expected }) => {
    const file = repoPathSchema.parse("src/application/a.ts");

    const read = mapImportToTarget({
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
      generated: [],
      files: new Set([file]),
      declaredTargets: {
        readOwnPackages: () => [
          { name: "core", manifest: repoPathSchema.parse("packages/core/package.json") },
        ],
        readResolvedModule: () => ({ resolved: "file", file: resolved }),
      },
      file,
      specifier: "core",
      form: "import-from",
      reach: "declared",
    });

    expect(read).toStrictEqual(expected);
  });
});
