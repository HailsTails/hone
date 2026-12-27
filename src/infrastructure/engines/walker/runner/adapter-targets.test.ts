import { describe, expect, it } from "vitest";

import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { mapFileToJudgedLayer, mapImportToAdapters } from "./adapter-targets.ts";

const APPLICATION_LAYER = {
  name: "application",
  role: "application",
  folders: [repoPathSchema.parse("src/application")],
  reaches: ["adapters"],
} as const;

const ADAPTERS_LAYER = {
  name: "adapters",
  role: "adapters",
  folders: [repoPathSchema.parse("src/adapters")],
  reaches: [],
} as const;

describe("mapFileToJudgedLayer", () => {
  it.each([
    { name: "an application source file", file: "src/application/a.ts", judged: APPLICATION_LAYER },
    { name: "an application test file", file: "src/application/a.test.ts", judged: undefined },
    { name: "an adapters file", file: "src/adapters/a.ts", judged: undefined },
    { name: "a generated application file", file: "src/application/gen/a.ts", judged: undefined },
    { name: "a file in no layer", file: "scripts/a.ts", judged: undefined },
  ])("judges $name by its layer", ({ file, judged }) => {
    const layers = [APPLICATION_LAYER, ADAPTERS_LAYER];
    const generated = [{ files: ["src/application/gen/**"], outsideParty: "openapi" }];

    const layer = mapFileToJudgedLayer({
      layers,
      generated,
      file: repoPathSchema.parse(file),
      testFiles: { suffixes: ["test"], integrationSuffixes: [], folders: [] },
    });

    expect(layer).toStrictEqual(judged);
  });
});

describe("mapImportToAdapters", () => {
  it.each([
    {
      name: "an adapters file it reaches",
      target: "src/adapters/b.ts",
      specifier: "../adapters/b.ts",
      adapters: ADAPTERS_LAYER,
    },
    {
      name: "a generated adapters file",
      target: "src/adapters/gen/b.ts",
      specifier: "../adapters/gen/b.ts",
      adapters: undefined,
    },
    {
      name: "a file of its own layer",
      target: "src/application/b.ts",
      specifier: "./b.ts",
      adapters: undefined,
    },
  ])("gives the adapters layer of an import of $name", ({ target, specifier, adapters }) => {
    const file = repoPathSchema.parse("src/application/a.ts");
    const imported = repoPathSchema.parse(target);

    const reached = mapImportToAdapters({
      layers: [APPLICATION_LAYER, ADAPTERS_LAYER],
      generated: [{ files: ["src/adapters/gen/**"], outsideParty: "openapi" }],
      files: new Set([file, imported]),
      declaredTargets: {
        readOwnPackages: () => [],
        readResolvedModule: () => ({ resolved: "none" }),
      },
      file,
      layer: APPLICATION_LAYER,
      specifier,
      form: "import-from",
    });

    expect(reached).toStrictEqual(adapters);
  });

  it("gives no adapters layer the importer's layer does not reach", () => {
    const file = repoPathSchema.parse("src/application/a.ts");
    const imported = repoPathSchema.parse("src/adapters/b.ts");
    const unreaching = { ...APPLICATION_LAYER, reaches: [] };

    const reached = mapImportToAdapters({
      layers: [unreaching, ADAPTERS_LAYER],
      generated: [],
      files: new Set([file, imported]),
      declaredTargets: {
        readOwnPackages: () => [],
        readResolvedModule: () => ({ resolved: "none" }),
      },
      file,
      layer: unreaching,
      specifier: "../adapters/b.ts",
      form: "import-from",
    });

    expect(reached).toBeUndefined();
  });
});
