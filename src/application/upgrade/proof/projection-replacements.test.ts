import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";
import { replacementsOf } from "./projection-replacements.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";

const DISCIPLINES_ESLINT_MJS = "disciplines.eslint.mjs";

const ESLINT_CONFIG_MJS = "eslint.config.mjs";

const A_DISCIPLINES_ESLINT_MJS = "packages/a/disciplines.eslint.mjs";

const A_ESLINT_CONFIG_MJS = "packages/a/eslint.config.mjs";

const HONE_ESLINT_MJS = "hone.eslint.mjs";

const A_HONE_ESLINT_MJS = "packages/a/hone.eslint.mjs";

const importing = (specifier: string): string =>
  `import disciplines from "${specifier}";\nexport default [...disciplines];\n`;

const PACKAGE_CONFIG_OVER_VERSION_ONE =
  'import root from "../../disciplines.eslint.mjs";\nimport slice from "./disciplines.eslint.mjs";\nexport default [...root, ...slice];\n';

const PACKAGE_CONFIG_OVER_VERSION_TWO =
  'import root from "../../hone.eslint.mjs";\nimport slice from "./hone.eslint.mjs";\nexport default [...root, ...slice];\n';

const createRootVersionOne = (paths: {
  readonly disciplinesEslintMjs: RepoPath;
  readonly eslintConfigMjs: RepoPath;
}) => {
  const rootVersionOne: VersionOneProjection = {
    projection: paths.disciplinesEslintMjs,
    teamConfigs: [{ file: paths.eslintConfigMjs, text: importing("./disciplines.eslint.mjs") }],
  };
  return rootVersionOne;
};

const createSliceVersionOne = (paths: {
  readonly aDisciplinesEslintMjs: RepoPath;
  readonly aEslintConfigMjs: RepoPath;
}) => {
  const sliceVersionOne: VersionOneProjection = {
    projection: paths.aDisciplinesEslintMjs,
    teamConfigs: [
      {
        file: paths.aEslintConfigMjs,
        text: importing("./disciplines.eslint.mjs"),
      },
    ],
  };
  return sliceVersionOne;
};

const ROOT_VERSION_TWO = {
  text: "root projection",
} satisfies Omit<PlannedRepoFile, "file">;

const SLICE_VERSION_TWO = {
  text: "slice projection",
} satisfies Omit<PlannedRepoFile, "file">;

describe("replacementsOf", () => {
  it("rewrites the config of the root projection to import the version 2 root projection", () => {
    const paths = everyOk({
      entries: [DISCIPLINES_ESLINT_MJS, ESLINT_CONFIG_MJS, HONE_ESLINT_MJS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [disciplinesEslintMjs, eslintConfigMjs, honeEslintMjs] = paths.value;

    const rootVersionOne = createRootVersionOne({ disciplinesEslintMjs, eslintConfigMjs });

    const replacements = replacementsOf({
      projections: [rootVersionOne],
      projected: [{ ...ROOT_VERSION_TWO, file: honeEslintMjs }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("rewrites each slice's config to import the version 2 projection in the folder of that config", () => {
    const paths = everyOk({
      entries: [
        DISCIPLINES_ESLINT_MJS,
        ESLINT_CONFIG_MJS,
        A_DISCIPLINES_ESLINT_MJS,
        A_ESLINT_CONFIG_MJS,
        HONE_ESLINT_MJS,
        A_HONE_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [
      disciplinesEslintMjs,
      eslintConfigMjs,
      aDisciplinesEslintMjs,
      aEslintConfigMjs,
      honeEslintMjs,
      aHoneEslintMjs,
    ] = paths.value;

    const sliceVersionOne = createSliceVersionOne({ aDisciplinesEslintMjs, aEslintConfigMjs });

    const rootVersionOne = createRootVersionOne({ disciplinesEslintMjs, eslintConfigMjs });

    const replacements = replacementsOf({
      projections: [rootVersionOne, sliceVersionOne],
      projected: [
        { ...ROOT_VERSION_TWO, file: honeEslintMjs },
        { ...SLICE_VERSION_TWO, file: aHoneEslintMjs },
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
      entries: ["disciplines.eslint.mjs", "packages/a/eslint.config.mjs", HONE_ESLINT_MJS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [disciplinesEslintMjs, aEslintConfigMjs, honeEslintMjs] = paths.value;

    const importedFromAbove: VersionOneProjection = {
      projection: disciplinesEslintMjs,
      teamConfigs: [
        {
          file: aEslintConfigMjs,
          text: importing("../../disciplines.eslint.mjs"),
        },
      ],
    };

    const replacements = replacementsOf({
      projections: [importedFromAbove],
      projected: [{ ...ROOT_VERSION_TWO, file: honeEslintMjs }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("../../hone.eslint.mjs") }],
    });
  });

  it("rewrites a config that imports the root and a package projection, each to the version 2 projection of its own folder", () => {
    const paths = everyOk({
      entries: [
        "eslint.config.mjs",
        DISCIPLINES_ESLINT_MJS,
        A_DISCIPLINES_ESLINT_MJS,
        A_ESLINT_CONFIG_MJS,
        HONE_ESLINT_MJS,
        A_HONE_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [
      eslintConfigMjs,
      disciplinesEslintMjs,
      aDisciplinesEslintMjs,
      aEslintConfigMjs,
      honeEslintMjs,
      aHoneEslintMjs,
    ] = paths.value;

    const sliceVersionOne = createSliceVersionOne({ aDisciplinesEslintMjs, aEslintConfigMjs });

    const rootVersionOne = createRootVersionOne({ disciplinesEslintMjs, eslintConfigMjs });

    const rootConfig = {
      file: eslintConfigMjs,
      text: `import root from "./disciplines.eslint.mjs";
import slice from "./packages/a/disciplines.eslint.mjs";
export default [...slice, ...root];
`,
    };

    const replacements = replacementsOf({
      projections: [
        { ...rootVersionOne, teamConfigs: [rootConfig] },
        { ...sliceVersionOne, teamConfigs: [rootConfig] },
      ],
      projected: [
        { ...ROOT_VERSION_TWO, file: honeEslintMjs },
        { ...SLICE_VERSION_TWO, file: aHoneEslintMjs },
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
    const paths = everyOk({
      entries: [
        "eslint.config.mjs",
        "packages/a/eslint.config.mjs",
        "disciplines.eslint.mjs",
        "packages/a/disciplines.eslint.mjs",
        HONE_ESLINT_MJS,
        A_HONE_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [
      eslintConfigMjs,
      aEslintConfigMjs,
      disciplinesEslintMjs,
      aDisciplinesEslintMjs,
      honeEslintMjs,
      aHoneEslintMjs,
    ] = paths.value;

    const rootConfig = {
      file: eslintConfigMjs,
      text: importing("./disciplines.eslint.mjs"),
    };
    const packageConfig = {
      file: aEslintConfigMjs,
      text: PACKAGE_CONFIG_OVER_VERSION_ONE,
    };

    const replacements = replacementsOf({
      projections: [
        {
          projection: disciplinesEslintMjs,
          teamConfigs: [rootConfig, packageConfig],
        },
        {
          projection: aDisciplinesEslintMjs,
          teamConfigs: [packageConfig],
        },
      ],
      projected: [
        { ...ROOT_VERSION_TWO, file: honeEslintMjs },
        { ...SLICE_VERSION_TWO, file: aHoneEslintMjs },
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
        "disciplines.eslint.mjs",
        A_DISCIPLINES_ESLINT_MJS,
        A_ESLINT_CONFIG_MJS,
        HONE_ESLINT_MJS,
        A_HONE_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [
      disciplinesEslintMjs,
      aDisciplinesEslintMjs,
      aEslintConfigMjs,
      honeEslintMjs,
      aHoneEslintMjs,
    ] = paths.value;

    const sliceVersionOne = createSliceVersionOne({ aDisciplinesEslintMjs, aEslintConfigMjs });

    const replacements = replacementsOf({
      projections: [{ projection: disciplinesEslintMjs, teamConfigs: [] }, sliceVersionOne],
      projected: [
        { ...ROOT_VERSION_TWO, file: honeEslintMjs },
        { ...SLICE_VERSION_TWO, file: aHoneEslintMjs },
      ],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "packages/a/eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("lets an unimported projection go when version 2 projects nothing in its folder", () => {
    const paths = everyOk({
      entries: [
        "packages/a/disciplines.eslint.mjs",
        DISCIPLINES_ESLINT_MJS,
        ESLINT_CONFIG_MJS,
        HONE_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [aDisciplinesEslintMjs, disciplinesEslintMjs, eslintConfigMjs, honeEslintMjs] =
      paths.value;

    const rootVersionOne = createRootVersionOne({ disciplinesEslintMjs, eslintConfigMjs });

    const replacements = replacementsOf({
      projections: [rootVersionOne, { projection: aDisciplinesEslintMjs, teamConfigs: [] }],
      projected: [{ ...ROOT_VERSION_TWO, file: honeEslintMjs }],
    });

    expect(replacements).toEqual({
      outcome: "ok",
      value: [{ file: "eslint.config.mjs", text: importing("./hone.eslint.mjs") }],
    });
  });

  it("refuses a version 1 projection whose config has no version 2 projection in its folder", () => {
    const paths = everyOk({
      entries: [
        DISCIPLINES_ESLINT_MJS,
        ESLINT_CONFIG_MJS,
        A_DISCIPLINES_ESLINT_MJS,
        A_ESLINT_CONFIG_MJS,
        HONE_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [
      disciplinesEslintMjs,
      eslintConfigMjs,
      aDisciplinesEslintMjs,
      aEslintConfigMjs,
      honeEslintMjs,
    ] = paths.value;

    const sliceVersionOne = createSliceVersionOne({ aDisciplinesEslintMjs, aEslintConfigMjs });

    const rootVersionOne = createRootVersionOne({ disciplinesEslintMjs, eslintConfigMjs });

    const replacements = replacementsOf({
      projections: [rootVersionOne, sliceVersionOne],
      projected: [{ ...ROOT_VERSION_TWO, file: honeEslintMjs }],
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
      entries: [
        DISCIPLINES_ESLINT_MJS,
        ESLINT_CONFIG_MJS,
        HONE_ESLINT_MJS,
        A_HONE_ESLINT_MJS,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [disciplinesEslintMjs, eslintConfigMjs, honeEslintMjs, aHoneEslintMjs] = paths.value;

    const rootVersionOne = createRootVersionOne({ disciplinesEslintMjs, eslintConfigMjs });

    const replacements = replacementsOf({
      projections: [rootVersionOne],
      projected: [
        { ...ROOT_VERSION_TWO, file: honeEslintMjs },
        { ...SLICE_VERSION_TWO, file: aHoneEslintMjs },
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

  it("refuses a version 2 projection when version 1 wrote none", () => {
    const honeEslintMjs = createRepoPath(HONE_ESLINT_MJS);
    assert(honeEslintMjs.outcome === "ok");

    const replacements = replacementsOf({
      projections: [],
      projected: [{ ...ROOT_VERSION_TWO, file: honeEslintMjs.value }],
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
      entries: ["eslint.config.mjs", DISCIPLINES_ESLINT_MJS, HONE_ESLINT_MJS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, disciplinesEslintMjs, honeEslintMjs] = paths.value;

    const rootVersionOne = createRootVersionOne({ disciplinesEslintMjs, eslintConfigMjs });

    const named: VersionOneProjection = {
      ...rootVersionOne,
      teamConfigs: [
        {
          file: eslintConfigMjs,
          text: `${importing("./disciplines.eslint.mjs")}// disciplines.eslint.mjs\nconst other = "disciplines.eslint.mjs";\n`,
        },
      ],
    };

    const replacements = replacementsOf({
      projections: [named],
      projected: [{ ...ROOT_VERSION_TWO, file: honeEslintMjs }],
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
