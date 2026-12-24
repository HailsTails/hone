import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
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
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection.value, config: rootConfig.value }),
      ],
      projected: [{ file: rootProjected.value, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("rewrites each slice's config to import the version 2 projection in the folder of that config", () => {
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const sliceProjection = createRepoPath(SLICE_PROJECTION);
    assert(sliceProjection.outcome === "ok");
    const sliceConfig = createRepoPath(SLICE_CONFIG);
    assert(sliceConfig.outcome === "ok");
    const sliceProjected = createRepoPath(SLICE_PROJECTED);
    assert(sliceProjected.outcome === "ok");

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection.value, config: rootConfig.value }),
        createConfigured({ projection: sliceProjection.value, config: sliceConfig.value }),
      ],
      projected: [
        { file: rootProjected.value, text: "root projection" },
        { file: sliceProjected.value, text: "slice projection" },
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
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const sliceConfig = createRepoPath(SLICE_CONFIG);
    assert(sliceConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const importedFromAbove: VersionOneProjection = {
      projection: rootProjection.value,
      teamConfigs: [
        {
          file: sliceConfig.value,
          text: importing("../../disciplines.eslint.mjs"),
        },
      ],
    };

    const replacements = replacementsOf({
      projections: [importedFromAbove],
      projected: [{ file: rootProjected.value, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("../../hone.eslint.mjs") }],
    });
  });

  it("rewrites a config that imports the root and a package projection, each to the version 2 projection of its own folder", () => {
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const sliceProjection = createRepoPath(SLICE_PROJECTION);
    assert(sliceProjection.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const sliceProjected = createRepoPath(SLICE_PROJECTED);
    assert(sliceProjected.outcome === "ok");
    const rootEntry = {
      file: rootConfig.value,
      text: `import root from "./disciplines.eslint.mjs";
import slice from "./packages/a/disciplines.eslint.mjs";
export default [...slice, ...root];
`,
    };

    const replacements = replacementsOf({
      projections: [
        { projection: rootProjection.value, teamConfigs: [rootEntry] },
        { projection: sliceProjection.value, teamConfigs: [rootEntry] },
      ],
      projected: [
        { file: rootProjected.value, text: "root projection" },
        { file: sliceProjected.value, text: "slice projection" },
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
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const sliceProjection = createRepoPath(SLICE_PROJECTION);
    assert(sliceProjection.outcome === "ok");
    const sliceConfig = createRepoPath(SLICE_CONFIG);
    assert(sliceConfig.outcome === "ok");
    const sliceProjected = createRepoPath(SLICE_PROJECTED);
    assert(sliceProjected.outcome === "ok");
    const rootEntry = {
      file: rootConfig.value,
      text: importing("./disciplines.eslint.mjs"),
    };
    const packageConfig = {
      file: sliceConfig.value,
      text: PACKAGE_CONFIG_OVER_VERSION_ONE,
    };

    const replacements = replacementsOf({
      projections: [
        {
          projection: rootProjection.value,
          teamConfigs: [rootEntry, packageConfig],
        },
        {
          projection: sliceProjection.value,
          teamConfigs: [packageConfig],
        },
      ],
      projected: [
        { file: rootProjected.value, text: "root projection" },
        { file: sliceProjected.value, text: "slice projection" },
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
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const sliceProjection = createRepoPath(SLICE_PROJECTION);
    assert(sliceProjection.outcome === "ok");
    const sliceConfig = createRepoPath(SLICE_CONFIG);
    assert(sliceConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const sliceProjected = createRepoPath(SLICE_PROJECTED);
    assert(sliceProjected.outcome === "ok");

    const replacements = replacementsOf({
      projections: [
        { projection: rootProjection.value, teamConfigs: [] },
        createConfigured({ projection: sliceProjection.value, config: sliceConfig.value }),
      ],
      projected: [
        { file: rootProjected.value, text: "root projection" },
        { file: sliceProjected.value, text: "slice projection" },
      ],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("lets an unimported projection go when version 2 projects nothing in its folder", () => {
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const sliceProjection = createRepoPath(SLICE_PROJECTION);
    assert(sliceProjection.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection.value, config: rootConfig.value }),
        { projection: sliceProjection.value, teamConfigs: [] },
      ],
      projected: [{ file: rootProjected.value, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("refuses a version 1 projection whose config has no version 2 projection in its folder", () => {
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const sliceProjection = createRepoPath(SLICE_PROJECTION);
    assert(sliceProjection.outcome === "ok");
    const sliceConfig = createRepoPath(SLICE_CONFIG);
    assert(sliceConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection.value, config: rootConfig.value }),
        createConfigured({ projection: sliceProjection.value, config: sliceConfig.value }),
      ],
      projected: [{ file: rootProjected.value, text: "root projection" }],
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
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const sliceProjected = createRepoPath(SLICE_PROJECTED);
    assert(sliceProjected.outcome === "ok");

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection.value, config: rootConfig.value }),
      ],
      projected: [
        { file: rootProjected.value, text: "root projection" },
        { file: sliceProjected.value, text: "slice projection" },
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
    const checksPath = createRepoPath(CHECKS_MODULE);
    assert(checksPath.outcome === "ok");
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const checksModule: PlannedRepoFile = {
      file: checksPath.value,
      text: "checks module",
    };

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection.value, config: rootConfig.value }),
      ],
      projected: [checksModule, { file: rootProjected.value, text: "root projection" }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("refuses a version 1 projection whose folder holds only the checks module", () => {
    const checksPath = createRepoPath(CHECKS_MODULE);
    assert(checksPath.outcome === "ok");
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const checksModule: PlannedRepoFile = {
      file: checksPath.value,
      text: "checks module",
    };

    const replacements = replacementsOf({
      projections: [
        createConfigured({ projection: rootProjection.value, config: rootConfig.value }),
      ],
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
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");

    const replacements = replacementsOf({
      projections: [],
      projected: [{ file: rootProjected.value, text: "root projection" }],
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
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const rootConfig = createRepoPath(ROOT_CONFIG);
    assert(rootConfig.outcome === "ok");
    const rootProjected = createRepoPath(ROOT_PROJECTED);
    assert(rootProjected.outcome === "ok");
    const named: VersionOneProjection = {
      projection: rootProjection.value,
      teamConfigs: [
        {
          file: rootConfig.value,
          text: `${importing("./disciplines.eslint.mjs")}// disciplines.eslint.mjs\nconst other = "disciplines.eslint.mjs";\n`,
        },
      ],
    };

    const replacements = replacementsOf({
      projections: [named],
      projected: [{ file: rootProjected.value, text: "root projection" }],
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
