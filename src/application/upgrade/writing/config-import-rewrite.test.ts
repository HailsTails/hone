import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { projectionImportingOf, rewrittenConfigOf } from "./config-import-rewrite.ts";

const ESLINT_CONFIG_MJS = "eslint.config.mjs";

const WEB_ESLINT_CONFIG_MJS = "web/eslint.config.mjs";

const PACKAGES_WEB_ESLINT_CONFIG_MJS = "packages/web/eslint.config.mjs";

const PACKAGE_VERSION_ONE = "packages/a/disciplines.eslint.mjs";

const PACKAGE_VERSION_TWO = "packages/a/hone.eslint.mjs";

const VERSION_ONE = "disciplines.eslint.mjs";

const VERSION_TWO = "hone.eslint.mjs";

const createPair = (paths: { readonly versionOne: RepoPath; readonly versionTwo: RepoPath }) => {
  const pair = { versionOneProjection: paths.versionOne, versionTwoProjection: paths.versionTwo };
  return pair;
};

describe("rewrittenConfigOf rewriting the one import of the version 1 projection", () => {
  it.each([
    {
      name: "a config at the repository root",
      file: ESLINT_CONFIG_MJS,
      text: 'import projection from "./disciplines.eslint.mjs";\nexport default [...projection];\n',
      rewritten: 'import projection from "./hone.eslint.mjs";\nexport default [...projection];\n',
    },
    {
      name: "a config in a folder, single-quoted",
      file: WEB_ESLINT_CONFIG_MJS,
      text: "import base from '../disciplines.eslint.mjs';\nexport default [...base, { files: ['**/*.ts'] }];\n",
      rewritten:
        "import base from '../hone.eslint.mjs';\nexport default [...base, { files: ['**/*.ts'] }];\n",
    },
    {
      name: "a config two folders deep, among other imports",
      file: PACKAGES_WEB_ESLINT_CONFIG_MJS,
      text: 'import js from "@eslint/js";\nimport rules from "../../disciplines.eslint.mjs";\nexport default [js.configs.recommended, ...rules];\n',
      rewritten:
        'import js from "@eslint/js";\nimport rules from "../../hone.eslint.mjs";\nexport default [js.configs.recommended, ...rules];\n',
    },
    {
      name: "a config whose import spans several lines",
      file: ESLINT_CONFIG_MJS,
      text: 'import projection\n  from "./disciplines.eslint.mjs";\nexport default [...projection];\n',
      rewritten:
        'import projection\n  from "./hone.eslint.mjs";\nexport default [...projection];\n',
    },
  ] as const)("rewrites only the specifier in $name", ({ file, text, rewritten }) => {
    const configFile = createRepoPath(file);
    assert(configFile.outcome === "ok");
    const paths = everyOk({
      entries: [VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({ file: configFile.value, text, pairs: [pair] });

    expect(rewrittenConfig).toEqual({
      outcome: "ok",
      value: rewritten,
    });
  });
});

describe("rewrittenConfigOf refusing what it cannot rewrite safely", () => {
  it("refuses a config with no import of the version 1 projection, naming the file", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: 'import js from "@eslint/js";\nexport default [js.configs.recommended];\n',
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: {
        kind: "no-projection-import",
        file: "eslint.config.mjs",
        projection: "disciplines.eslint.mjs",
      },
    });
  });

  it("refuses a config whose only import of that name resolves to another folder's file", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: 'import other from "./web/disciplines.eslint.mjs";\nexport default [...other];\n',
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: {
        kind: "no-projection-import",
        file: "eslint.config.mjs",
        projection: "disciplines.eslint.mjs",
      },
    });
  });

  it("refuses a config that imports the version 1 projection twice, naming the file and the count", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: 'import first from "./disciplines.eslint.mjs";\nimport second from "./disciplines.eslint.mjs";\nexport default [...first, ...second];\n',
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: { kind: "several-projection-imports", file: "eslint.config.mjs", count: 2 },
    });
  });

  it.each([
    {
      name: "an import commented out with a line comment",
      text: '// import projection from "./disciplines.eslint.mjs";\nexport default [];\n',
    },
    {
      name: "an import commented out with a block comment",
      text: '/* import projection from "./disciplines.eslint.mjs"; */\nexport default [];\n',
    },
    {
      name: "an import with a default and named bindings",
      text: 'import projection, { extra } from "./disciplines.eslint.mjs";\nexport default [...projection];\n',
    },
    {
      name: "a namespace import",
      text: 'import * as projection from "./disciplines.eslint.mjs";\nexport default [...projection.default];\n',
    },
    {
      name: "a type import",
      text: 'import type projection from "./disciplines.eslint.mjs";\nexport default [];\n',
    },
  ])(
    "refuses a config whose only mention of the projection is $name, naming the file",
    ({ text }) => {
      const paths = everyOk({
        entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

      const pair = createPair({ versionOne, versionTwo });

      const rewrittenConfig = rewrittenConfigOf({
        file: eslintConfigMjs,
        text,
        pairs: [pair],
      });

      expect(rewrittenConfig).toEqual({
        outcome: "failed",
        error: {
          kind: "no-projection-import",
          file: "eslint.config.mjs",
          projection: "disciplines.eslint.mjs",
        },
      });
    },
  );

  it("refuses a config whose import follows a string holding two slashes on its line, as the comment blanking hides it", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: 'const docs = "https://example.test"; import projection from "./disciplines.eslint.mjs";\nexport default [...projection];\n',
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: {
        kind: "no-projection-import",
        file: "eslint.config.mjs",
        projection: "disciplines.eslint.mjs",
      },
    });
  });

  it("refuses a config whose second import of the projection a string holding two slashes hides, never rewriting only the first", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: 'import first from "./disciplines.eslint.mjs";\nconst docs = "https://example.test"; import second from "./disciplines.eslint.mjs";\n',
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: { kind: "projection-named-elsewhere", file: "eslint.config.mjs" },
    });
  });

  it("refuses a config that names the projection in a string beside its import, naming the file", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: 'import projection from "./disciplines.eslint.mjs";\nconst named = "disciplines.eslint.mjs";\nexport default [...projection];\n',
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: { kind: "projection-named-elsewhere", file: "eslint.config.mjs" },
    });
  });

  it("refuses a config that names the projection anywhere else, naming the file", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: 'import projection from "./disciplines.eslint.mjs";\nexport default [...projection]; // see disciplines.eslint.mjs\n',
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: { kind: "projection-named-elsewhere", file: "eslint.config.mjs" },
    });
  });
});

describe("rewrittenConfigOf over a config that imports several version 1 projections of the same file name", () => {
  const createPackagePair = (paths: {
    readonly packageVersionOne: RepoPath;
    readonly packageVersionTwo: RepoPath;
  }) => {
    const packagePair = {
      versionOneProjection: paths.packageVersionOne,
      versionTwoProjection: paths.packageVersionTwo,
    };
    return packagePair;
  };

  const TEXT =
    'import root from "./disciplines.eslint.mjs";\nimport slice from "./packages/a/disciplines.eslint.mjs";\nexport default [...slice, ...root];\n';

  it("renames every import to the version 2 projection of its own pair", () => {
    const paths = everyOk({
      entries: [
        "eslint.config.mjs",
        VERSION_ONE,
        VERSION_TWO,
        PACKAGE_VERSION_ONE,
        PACKAGE_VERSION_TWO,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo, packageVersionOne, packageVersionTwo] =
      paths.value;

    const packagePair = createPackagePair({ packageVersionOne, packageVersionTwo });

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: TEXT,
      pairs: [pair, packagePair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "ok",
      value:
        'import root from "./hone.eslint.mjs";\nimport slice from "./packages/a/hone.eslint.mjs";\nexport default [...slice, ...root];\n',
    });
  });

  it("refuses a config that imports a projection of that file name no pair holds, naming the file", () => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE, VERSION_TWO] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne, versionTwo] = paths.value;

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: TEXT,
      pairs: [pair],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: { kind: "projection-named-elsewhere", file: "eslint.config.mjs" },
    });
  });

  it("refuses a config that imports none of a pair's projection, naming that projection", () => {
    const paths = everyOk({
      entries: [
        "eslint.config.mjs",
        "other/disciplines.eslint.mjs",
        VERSION_ONE,
        VERSION_TWO,
        PACKAGE_VERSION_ONE,
        PACKAGE_VERSION_TWO,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [
      eslintConfigMjs,
      disciplinesEslintMjs,
      versionOne,
      versionTwo,
      packageVersionOne,
      packageVersionTwo,
    ] = paths.value;

    const packagePair = createPackagePair({ packageVersionOne, packageVersionTwo });

    const pair = createPair({ versionOne, versionTwo });

    const rewrittenConfig = rewrittenConfigOf({
      file: eslintConfigMjs,
      text: TEXT,
      pairs: [pair, { ...packagePair, versionOneProjection: disciplinesEslintMjs }],
    });

    expect(rewrittenConfig).toEqual({
      outcome: "failed",
      error: {
        kind: "no-projection-import",
        file: "eslint.config.mjs",
        projection: "other/disciplines.eslint.mjs",
      },
    });
  });
});

describe("projectionImportingOf", () => {
  it.each([
    {
      name: "a static default import of the projection",
      text: 'import projection from "./disciplines.eslint.mjs";\n',
      importing: "imports",
    },
    {
      name: "a dynamic import of the projection",
      text: 'const projection = await import("./disciplines.eslint.mjs");\n',
      importing: "does-not-import",
    },
    {
      name: "an import of a file of another name",
      text: 'import other from "./other.mjs";\n',
      importing: "does-not-import",
    },
  ] as const)("reads $name as $importing", ({ text, importing }) => {
    const paths = everyOk({
      entries: ["eslint.config.mjs", VERSION_ONE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [eslintConfigMjs, versionOne] = paths.value;

    const projectionImporting = projectionImportingOf({
      file: eslintConfigMjs,
      text,
      versionOneProjection: versionOne,
    });

    expect(projectionImporting).toBe(importing);
  });
});
