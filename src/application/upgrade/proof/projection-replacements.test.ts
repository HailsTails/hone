import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";
import { replacementsOf } from "./projection-replacements.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";

const importing = (specifier: string): string =>
  `import disciplines from "${specifier}";\nexport default [...disciplines];\n`;

const PACKAGE_CONFIG_OVER_VERSION_ONE =
  'import root from "../../disciplines.eslint.mjs";\nimport slice from "./disciplines.eslint.mjs";\nexport default [...root, ...slice];\n';

const PACKAGE_CONFIG_OVER_VERSION_TWO =
  'import root from "../../hone.eslint.mjs";\nimport slice from "./hone.eslint.mjs";\nexport default [...root, ...slice];\n';

const ROOT_PROJECTION = "disciplines.eslint.mjs";

const ROOT_CONFIG = "eslint.config.mjs";

const ROOT_PROJECTED = "hone.eslint.mjs";

const SLICE_PROJECTION = "packages/a/disciplines.eslint.mjs";

const SLICE_CONFIG = "packages/a/eslint.config.mjs";

const SLICE_PROJECTED = "packages/a/hone.eslint.mjs";

const CHECKS_MODULE = "hone.eslint.checks.mjs";

const createConfigured = (request: {
  readonly projection: RepoPath;
  readonly config: RepoPath;
}): VersionOneProjection => ({
  projection: request.projection,
  teamConfigs: [{ file: request.config, text: importing("./disciplines.eslint.mjs") }],
});

describe("replacementsOf", () => {
  it("rewrites the config of the root projection to import the version 2 root projection", () => {
    const paths = everyOk({
      entries: [ROOT_PROJECTION, ROOT_CONFIG, ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjection, rootConfig, rootProjected] = paths.value;

    const replacements = replacementsOf({
      projections: [createConfigured({ projection: rootProjection, config: rootConfig })],
      projected: [{ file: rootProjected, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("rewrites each slice's config to import the version 2 projection in the folder of that config", () => {
    const roots = everyOk({
      entries: [ROOT_PROJECTION, ROOT_CONFIG, ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [rootProjection, rootConfig, rootProjected] = roots.value;
    const slices = everyOk({
      entries: [SLICE_PROJECTION, SLICE_CONFIG, SLICE_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(slices.outcome === "ok");
    const [sliceProjection, sliceConfig, sliceProjected] = slices.value;

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection, config: rootConfig }),
        createConfigured({ projection: sliceProjection, config: sliceConfig }),
      ],
      projected: [
        { file: rootProjected, text: "root projection" },
        { file: sliceProjected, text: "slice projection" },
      ],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [
        { file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") },
        { file: "packages/a/eslint.config.mjs", text: importing("./hone.eslint.mjs") },
      ],
    });
  });

  it("pairs by the folder of the version 1 projection, pointing a config in another folder at it by a relative import", () => {
    const paths = everyOk({
      entries: [ROOT_PROJECTION, SLICE_CONFIG, ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjection, sliceConfig, rootProjected] = paths.value;
    const importedFromAbove: VersionOneProjection = {
      projection: rootProjection,
      teamConfigs: [
        {
          file: sliceConfig,
          text: importing("../../disciplines.eslint.mjs"),
        },
      ],
    };

    const replacements = replacementsOf({
      projections: [importedFromAbove],
      projected: [{ file: rootProjected, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("../../hone.eslint.mjs") }],
    });
  });

  it("rewrites a config that imports the root and a package projection, each to the version 2 projection of its own folder", () => {
    const paths = everyOk({
      entries: [
        ROOT_CONFIG,
        ROOT_PROJECTION,
        SLICE_PROJECTION,
        ROOT_PROJECTED,
        SLICE_PROJECTED,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootConfig, rootProjection, sliceProjection, rootProjected, sliceProjected] =
      paths.value;
    const rootEntry = {
      file: rootConfig,
      text: `import root from "./disciplines.eslint.mjs";
import slice from "./packages/a/disciplines.eslint.mjs";
export default [...slice, ...root];
`,
    };

    const replacements = replacementsOf({
      projections: [
        { projection: rootProjection, teamConfigs: [rootEntry] },
        { projection: sliceProjection, teamConfigs: [rootEntry] },
      ],
      projected: [
        { file: rootProjected, text: "root projection" },
        { file: sliceProjected, text: "slice projection" },
      ],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [
        {
          file: "eslint.config.mjs",
          text: `import root from "./hone.eslint.mjs";
import slice from "./packages/a/hone.eslint.mjs";
export default [...slice, ...root];
`,
        },
      ],
    });
  });

  it("rewrites every config that imports a projection, a package config importing both its own and the root projection", () => {
    const roots = everyOk({
      entries: [ROOT_PROJECTION, ROOT_CONFIG, ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [rootProjection, rootConfig, rootProjected] = roots.value;
    const slices = everyOk({
      entries: [SLICE_PROJECTION, SLICE_CONFIG, SLICE_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(slices.outcome === "ok");
    const [sliceProjection, sliceConfig, sliceProjected] = slices.value;
    const rootEntry = {
      file: rootConfig,
      text: importing("./disciplines.eslint.mjs"),
    };
    const packageConfig = {
      file: sliceConfig,
      text: PACKAGE_CONFIG_OVER_VERSION_ONE,
    };

    const replacements = replacementsOf({
      projections: [
        {
          projection: rootProjection,
          teamConfigs: [rootEntry, packageConfig],
        },
        {
          projection: sliceProjection,
          teamConfigs: [packageConfig],
        },
      ],
      projected: [
        { file: rootProjected, text: "root projection" },
        { file: sliceProjected, text: "slice projection" },
      ],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [
        { file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") },
        { file: "packages/a/eslint.config.mjs", text: PACKAGE_CONFIG_OVER_VERSION_TWO },
      ],
    });
  });

  it("replaces nothing when version 1 wrote no projection and version 2 projects none", () => {
    const replacements = replacementsOf({ projections: [], projected: [] });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [],
    });
  });

  it("replaces an unimported projection by the version 2 projection in its folder, rewriting nothing for it", () => {
    const paths = everyOk({
      entries: [
        ROOT_PROJECTION,
        SLICE_PROJECTION,
        SLICE_CONFIG,
        ROOT_PROJECTED,
        SLICE_PROJECTED,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjection, sliceProjection, sliceConfig, rootProjected, sliceProjected] =
      paths.value;

    const replacements = replacementsOf({
      projections: [
        { projection: rootProjection, teamConfigs: [] },
        createConfigured({ projection: sliceProjection, config: sliceConfig }),
      ],
      projected: [
        { file: rootProjected, text: "root projection" },
        { file: sliceProjected, text: "slice projection" },
      ],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("lets an unimported projection go when version 2 projects nothing in its folder", () => {
    const paths = everyOk({
      entries: [ROOT_PROJECTION, ROOT_CONFIG, SLICE_PROJECTION, ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjection, rootConfig, sliceProjection, rootProjected] = paths.value;

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection, config: rootConfig }),
        { projection: sliceProjection, teamConfigs: [] },
      ],
      projected: [{ file: rootProjected, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("refuses a version 1 projection whose config has no version 2 projection in its folder", () => {
    const paths = everyOk({
      entries: [
        ROOT_PROJECTION,
        ROOT_CONFIG,
        SLICE_PROJECTION,
        SLICE_CONFIG,
        ROOT_PROJECTED,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjection, rootConfig, sliceProjection, sliceConfig, rootProjected] = paths.value;

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection, config: rootConfig }),
        createConfigured({ projection: sliceProjection, config: sliceConfig }),
      ],
      projected: [{ file: rootProjected, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "failed",
      error: {
        kind: "projections-unpaired",
        refusal: {
          kind: "version-one-projection-unpaired",
          projection: "packages/a/disciplines.eslint.mjs",
          config: "packages/a/eslint.config.mjs",
          folder: "packages/a",
        },
      },
    });
  });

  it("refuses a version 2 projection that no version 1 projection stands behind", () => {
    const paths = everyOk({
      entries: [ROOT_PROJECTION, ROOT_CONFIG, ROOT_PROJECTED, SLICE_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjection, rootConfig, rootProjected, sliceProjected] = paths.value;

    const replacements = replacementsOf({
      projections: [createConfigured({ projection: rootProjection, config: rootConfig })],
      projected: [
        { file: rootProjected, text: "root projection" },
        { file: sliceProjected, text: "slice projection" },
      ],
    });

    expect(replacements).toEqual({
      outcome: "failed",
      error: {
        kind: "projections-unpaired",
        refusal: {
          kind: "version-two-projection-unpaired",
          file: "packages/a/hone.eslint.mjs",
          folder: "packages/a",
        },
      },
    });
  });

  it("pairs a folder's version 1 projection with the version 2 projection by its name, whatever module is listed before it in that folder", () => {
    const paths = everyOk({
      entries: [CHECKS_MODULE, ROOT_PROJECTION, ROOT_CONFIG, ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [checksPath, rootProjection, rootConfig, rootProjected] = paths.value;
    const checksModule: PlannedRepoFile = {
      file: checksPath,
      text: "checks module",
    };

    const replacements = replacementsOf({
      projections: [createConfigured({ projection: rootProjection, config: rootConfig })],
      projected: [checksModule, { file: rootProjected, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("refuses a version 1 projection whose folder holds only the checks module", () => {
    const paths = everyOk({
      entries: [CHECKS_MODULE, ROOT_PROJECTION, ROOT_CONFIG] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [checksPath, rootProjection, rootConfig] = paths.value;
    const checksModule: PlannedRepoFile = {
      file: checksPath,
      text: "checks module",
    };

    const replacements = replacementsOf({
      projections: [createConfigured({ projection: rootProjection, config: rootConfig })],
      projected: [checksModule],
    });

    expect(replacements).toEqual({
      outcome: "failed",
      error: {
        kind: "projections-unpaired",
        refusal: {
          kind: "version-one-projection-unpaired",
          projection: "disciplines.eslint.mjs",
          config: "eslint.config.mjs",
          folder: "",
        },
      },
    });
  });

  it("refuses a version 2 projection when version 1 wrote none", () => {
    const paths = everyOk({
      entries: [ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjected] = paths.value;

    const replacements = replacementsOf({
      projections: [],
      projected: [{ file: rootProjected, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "failed",
      error: {
        kind: "projections-unpaired",
        refusal: { kind: "version-two-projection-unpaired", file: "hone.eslint.mjs", folder: "" },
      },
    });
  });

  it("refuses a config that names its projection outside the import", () => {
    const paths = everyOk({
      entries: [ROOT_PROJECTION, ROOT_CONFIG, ROOT_PROJECTED] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [rootProjection, rootConfig, rootProjected] = paths.value;
    const named: VersionOneProjection = {
      projection: rootProjection,
      teamConfigs: [
        {
          file: rootConfig,
          text: `${importing("./disciplines.eslint.mjs")}// disciplines.eslint.mjs\nconst other = "disciplines.eslint.mjs";\n`,
        },
      ],
    };

    const replacements = replacementsOf({
      projections: [named],
      projected: [{ file: rootProjected, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "failed",
      error: {
        kind: "config-import-refused",
        refusal: { kind: "projection-named-elsewhere", file: "eslint.config.mjs" },
      },
    });
  });
});
