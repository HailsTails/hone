import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";
import { replacementsOf } from "./projection-replacements.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";

const importing = (specifier: string): string =>
  `import disciplines from "${specifier}";\nexport default [...disciplines];\n`;

const PACKAGE_CONFIG_OVER_VERSION_ONE =
  'import root from "../../disciplines.eslint.mjs";\nimport slice from "./disciplines.eslint.mjs";\nexport default [...root, ...slice];\n';

const PACKAGE_CONFIG_OVER_VERSION_TWO =
  'import root from "../../hone.eslint.mjs";\nimport slice from "./hone.eslint.mjs";\nexport default [...root, ...slice];\n';

const ROOT_VERSION_ONE: VersionOneProjection = {
  projection: repoPathOf("disciplines.eslint.mjs"),
  teamConfigs: [
    { file: repoPathOf("eslint.config.mjs"), text: importing("./disciplines.eslint.mjs") },
  ],
};

const SLICE_VERSION_ONE: VersionOneProjection = {
  projection: repoPathOf("packages/a/disciplines.eslint.mjs"),
  teamConfigs: [
    {
      file: repoPathOf("packages/a/eslint.config.mjs"),
      text: importing("./disciplines.eslint.mjs"),
    },
  ],
};

const ROOT_VERSION_TWO: PlannedRepoFile = {
  file: repoPathOf("hone.eslint.mjs"),
  text: "root projection",
};

const SLICE_VERSION_TWO: PlannedRepoFile = {
  file: repoPathOf("packages/a/hone.eslint.mjs"),
  text: "slice projection",
};

describe("replacementsOf", () => {
  it("rewrites the config of the root projection to import the version 2 root projection", () => {
    const replacements = replacementsOf({
      projections: [ROOT_VERSION_ONE],
      projected: [ROOT_VERSION_TWO],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("rewrites each slice's config to import the version 2 projection in the folder of that config", () => {
    const replacements = replacementsOf({
      projections: [ROOT_VERSION_ONE, SLICE_VERSION_ONE],
      projected: [ROOT_VERSION_TWO, SLICE_VERSION_TWO],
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
    const importedFromAbove: VersionOneProjection = {
      projection: repoPathOf("disciplines.eslint.mjs"),
      teamConfigs: [
        {
          file: repoPathOf("packages/a/eslint.config.mjs"),
          text: importing("../../disciplines.eslint.mjs"),
        },
      ],
    };

    const replacements = replacementsOf({
      projections: [importedFromAbove],
      projected: [ROOT_VERSION_TWO],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("../../hone.eslint.mjs") }],
    });
  });

  it("rewrites a config that imports the root and a package projection, each to the version 2 projection of its own folder", () => {
    const rootConfig = {
      file: repoPathOf("eslint.config.mjs"),
      text: `import root from "./disciplines.eslint.mjs";
import slice from "./packages/a/disciplines.eslint.mjs";
export default [...slice, ...root];
`,
    };

    const replacements = replacementsOf({
      projections: [
        { ...ROOT_VERSION_ONE, teamConfigs: [rootConfig] },
        { ...SLICE_VERSION_ONE, teamConfigs: [rootConfig] },
      ],
      projected: [ROOT_VERSION_TWO, SLICE_VERSION_TWO],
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
    const rootConfig = {
      file: repoPathOf("eslint.config.mjs"),
      text: importing("./disciplines.eslint.mjs"),
    };
    const packageConfig = {
      file: repoPathOf("packages/a/eslint.config.mjs"),
      text: PACKAGE_CONFIG_OVER_VERSION_ONE,
    };

    const replacements = replacementsOf({
      projections: [
        {
          projection: repoPathOf("disciplines.eslint.mjs"),
          teamConfigs: [rootConfig, packageConfig],
        },
        {
          projection: repoPathOf("packages/a/disciplines.eslint.mjs"),
          teamConfigs: [packageConfig],
        },
      ],
      projected: [ROOT_VERSION_TWO, SLICE_VERSION_TWO],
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
    const replacements = replacementsOf({
      projections: [
        { projection: repoPathOf("disciplines.eslint.mjs"), teamConfigs: [] },
        SLICE_VERSION_ONE,
      ],
      projected: [ROOT_VERSION_TWO, SLICE_VERSION_TWO],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("lets an unimported projection go when version 2 projects nothing in its folder", () => {
    const replacements = replacementsOf({
      projections: [
        ROOT_VERSION_ONE,
        { projection: repoPathOf("packages/a/disciplines.eslint.mjs"), teamConfigs: [] },
      ],
      projected: [ROOT_VERSION_TWO],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("refuses a version 1 projection whose config has no version 2 projection in its folder", () => {
    const replacements = replacementsOf({
      projections: [ROOT_VERSION_ONE, SLICE_VERSION_ONE],
      projected: [ROOT_VERSION_TWO],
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
    const replacements = replacementsOf({
      projections: [ROOT_VERSION_ONE],
      projected: [ROOT_VERSION_TWO, SLICE_VERSION_TWO],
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
    const checksModule: PlannedRepoFile = {
      file: repoPathOf("hone.eslint.checks.mjs"),
      text: "checks module",
    };

    const replacements = replacementsOf({
      projections: [ROOT_VERSION_ONE],
      projected: [checksModule, ROOT_VERSION_TWO],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("refuses a version 1 projection whose folder holds only the checks module", () => {
    const checksModule: PlannedRepoFile = {
      file: repoPathOf("hone.eslint.checks.mjs"),
      text: "checks module",
    };

    const replacements = replacementsOf({
      projections: [ROOT_VERSION_ONE],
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
    const replacements = replacementsOf({ projections: [], projected: [ROOT_VERSION_TWO] });

    expect(replacements).toEqual({
      outcome: "failed",
      error: {
        kind: "projections-unpaired",
        refusal: { kind: "version-two-projection-unpaired", file: "hone.eslint.mjs", folder: "" },
      },
    });
  });

  it("refuses a config that names its projection outside the import", () => {
    const named: VersionOneProjection = {
      ...ROOT_VERSION_ONE,
      teamConfigs: [
        {
          file: repoPathOf("eslint.config.mjs"),
          text: `${importing("./disciplines.eslint.mjs")}// disciplines.eslint.mjs\nconst other = "disciplines.eslint.mjs";\n`,
        },
      ],
    };

    const replacements = replacementsOf({ projections: [named], projected: [ROOT_VERSION_TWO] });

    expect(replacements).toEqual({
      outcome: "failed",
      error: {
        kind: "config-import-refused",
        refusal: { kind: "projection-named-elsewhere", file: "eslint.config.mjs" },
      },
    });
  });
});
