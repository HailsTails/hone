import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../../src/domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../src/domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../src/domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../../src/domain/rule-set/clause-address.ts";
import { DEFAULT_TEST_FILES } from "../../../src/domain/settings/test-files.ts";
import { editionSchema } from "../../../src/infrastructure/content-files/edition.ts";
import {
  createChecksModuleText,
  createChecksProjectionText,
} from "../../../src/infrastructure/engines/eslint/runner/projection/checks-projection.ts";
import { loadEslintBoundary } from "../../../src/infrastructure/engines/eslint/runner/toolchain/eslint-boundary-load.ts";
import {
  loadParsePort,
  typeScriptPeersNamed,
} from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import type { ConsumerPackage, ConsumerText } from "./consumer-types-port.ts";
import { createConsumerTypesPort, createDefaultConsumerTypesPort } from "./consumer-types.ts";
import { createDefaultTypeScriptDeclarationPort } from "./typescript-declaration-port.ts";

const INSTALL_ROOT = `${import.meta.dirname}/../../..`;

const NODE_MODULES = `${INSTALL_ROOT}/node_modules`;

const ESLINT_LINES = [
  { folder: "eslint", version: "10.15.0" },
  { folder: "eslint-9", version: "9.39.5" },
];

const EMITTED_PLUGIN = createDefaultTypeScriptDeclarationPort().emit({
  sourceRoot: INSTALL_ROOT,
  entryPoints: ["src/eslint-plugin.ts"],
});

const CONSUMER_PACKAGE = '{ "name": "consumer", "type": "module" }';

const HONE_PACKAGE =
  '{ "name": "@hailstails/hone", "type": "module", "exports": { "./eslint-plugin": { "types": "./src/eslint-plugin.d.ts" } } }';

const PLUGIN_SPECIFIER = "@hailstails/hone/eslint-plugin";

const CHECKS = [
  {
    ruleSet: TOOL_RULE_SET,
    reported: [],
    symptom: "S-1",
    check: "C-1",
    ruleId: "hone/S-1-C-1",
    options: [{ maximum: 3 }],
  },
  {
    ruleSet: TOOL_RULE_SET,
    reported: [],
    symptom: "S-2",
    check: "C-2",
    ruleId: "hone/S-2-C-2",
    options: [],
  },
];

const MJS_TYPED_FILES = ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"];

const TS_TYPED_FILES = ["hone.eslint.ts", "hone.eslint.checks.ts"];

const createMjsProjectionTexts = (request: {
  readonly declarationText: string;
  readonly old: RepoPath;
  readonly sliceDirectory: RepoPath;
}): readonly ConsumerText[] => [
  { path: "package.json", text: CONSUMER_PACKAGE },
  {
    path: "hone.eslint.mjs",
    text: createChecksProjectionText({
      kind: "mjs",
      checksImport: "./hone.eslint.checks.mjs",
      typedFiles: MJS_TYPED_FILES,
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
      checks: CHECKS,
      answered: [{ ruleSet: TOOL_RULE_SET, symptom: "S-1", check: "C-1", file: request.old }],
    }),
  },
  {
    path: "packages/a/hone.eslint.mjs",
    text: createChecksProjectionText({
      kind: "mjs",
      checksImport: "../../hone.eslint.checks.mjs",
      typedFiles: MJS_TYPED_FILES,
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: request.sliceDirectory,
      checks: CHECKS,
      answered: [],
    }),
  },
  {
    path: "hone.eslint.checks.mjs",
    text: createChecksModuleText({
      kind: "mjs",
      typedFiles: MJS_TYPED_FILES,
      pluginImport: PLUGIN_SPECIFIER,
      namespacePluginImport: "@hailstails/hone/namespace-plugin",
      checks: CHECKS,
    }),
  },
  { path: "hone.eslint.d.mts", text: request.declarationText },
  { path: "packages/a/hone.eslint.d.mts", text: request.declarationText },
  { path: "hone.eslint.checks.d.mts", text: request.declarationText },
];

const createTsProjectionTexts = (request: {
  readonly directory: string;
  readonly old: RepoPath;
}): readonly ConsumerText[] => [
  {
    path: `${request.directory}hone.eslint.ts`,
    text: createChecksProjectionText({
      kind: "ts",
      checksImport: "./hone.eslint.checks.js",
      typedFiles: TS_TYPED_FILES,
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
      checks: CHECKS,
      answered: [{ ruleSet: TOOL_RULE_SET, symptom: "S-1", check: "C-1", file: request.old }],
    }),
  },
  {
    path: `${request.directory}hone.eslint.checks.ts`,
    text: createChecksModuleText({
      kind: "ts",
      typedFiles: TS_TYPED_FILES,
      pluginImport: PLUGIN_SPECIFIER,
      namespacePluginImport: "@hailstails/hone/namespace-plugin",
      checks: CHECKS,
    }),
  },
];

const ROOT_CONFIG = `import { defineConfig } from "eslint/config";
import hone from "./hone.eslint.mjs";

export default defineConfig([...hone, { files: ["**/*.ts"], rules: {} }]);
`;

const PACKAGE_CONFIG = `import { defineConfig } from "eslint/config";
import root from "../../hone.eslint.mjs";
import slice from "./hone.eslint.mjs";

export default defineConfig([...root, ...slice, { files: ["**/*.ts"], rules: {} }]);
`;

const createHonePackage = (request: {
  readonly declarations: readonly ConsumerText[];
}): ConsumerPackage => ({
  kind: "written",
  name: "@hailstails/hone",
  texts: [{ path: "package.json", text: HONE_PACKAGE }, ...request.declarations],
});

describe.each(ESLINT_LINES)(
  "the declaration beside a projection for $folder, where no package can be resolved",
  ({ version }) => {
    it.each(["bundler", "nodenext"] as const)(
      "compiles on its own under strict with skipLibCheck off, under %s resolution",
      async (resolution) => {
        const boundary = await loadEslintBoundary({ version });
        assert(boundary.outcome === "ok", "the ESLint line has a boundary");

        const diagnostics = await createDefaultConsumerTypesPort({
          installRoot: INSTALL_ROOT,
        }).read({
          entries: ["hone.eslint.d.mts"],
          resolution,
          form: "typescript",
          texts: [{ path: "hone.eslint.d.mts", text: boundary.value.declarationText }],
          packages: [],
        });

        expect(diagnostics).toEqual({ outcome: "ok", value: [] });
      },
    );
  },
);

describe.each(ESLINT_LINES)(
  "typed ESLint configs importing Hone's projections and plugin, compiled in memory against the consumer's own node_modules/eslint on $folder, under strict with skipLibCheck off (CD-47: nothing is spawned or written)",
  ({ folder, version }) => {
    describe.each(["bundler", "nodenext"] as const)("under %s resolution", (resolution) => {
      it("compiles .ts configs for the root projection and a package slice with the declarations beside them, a .ts config importing a ts kind projection as ./hone.eslint.js, and the plugin as ESLint's plugin type", async () => {
        const boundary = await loadEslintBoundary({ version });
        assert(boundary.outcome === "ok", "the ESLint line has a boundary");
        const plugin = await EMITTED_PLUGIN;
        assert(plugin.outcome === "ok", "the plugin's declarations are emitted");
        const paths = { old: "src/old.ts", sliceDirectory: "packages/a" } as const;
        assert(areRepoPaths(paths));
        const pluginUse = `import type { ESLint, Linter } from "eslint";
import hone from "${PLUGIN_SPECIFIER}";
export const plugin: ESLint.Plugin = hone;
export const configs: Linter.Config[] = [{ plugins: { hone } }];
`;
        const tsKindConfig = `import { defineConfig } from "eslint/config";
import hone from "./hone.eslint.js";
export default defineConfig([...hone, { files: ["**/*.ts"], rules: {} }]);
`;

        const diagnostics = await createDefaultConsumerTypesPort({
          installRoot: INSTALL_ROOT,
        }).read({
          entries: [
            "eslint.config.ts",
            "packages/a/eslint.config.ts",
            "plugin-use.ts",
            "ts-kind/eslint.config.ts",
          ],
          resolution,
          form: "typescript",
          texts: [
            ...createMjsProjectionTexts({
              declarationText: boundary.value.declarationText,
              ...paths,
            }),
            { path: "eslint.config.ts", text: ROOT_CONFIG },
            { path: "packages/a/eslint.config.ts", text: PACKAGE_CONFIG },
            { path: "plugin-use.ts", text: pluginUse },
            ...createTsProjectionTexts({ directory: "ts-kind/", old: paths.old }),
            { path: "ts-kind/eslint.config.ts", text: tsKindConfig },
          ],
          packages: [
            { kind: "installed", name: "eslint", nodeModules: NODE_MODULES, folder },
            createHonePackage({ declarations: plugin.value.declarations }),
          ],
        });

        expect(diagnostics).toEqual({ outcome: "ok", value: [] });
      });

      it("compiles checked .mjs configs for the root projection and a package slice with the declarations beside them", async () => {
        const boundary = await loadEslintBoundary({ version });
        assert(boundary.outcome === "ok", "the ESLint line has a boundary");
        const plugin = await EMITTED_PLUGIN;
        assert(plugin.outcome === "ok", "the plugin's declarations are emitted");
        const paths = { old: "src/old.ts", sliceDirectory: "packages/a" } as const;
        assert(areRepoPaths(paths));

        const diagnostics = await createDefaultConsumerTypesPort({
          installRoot: INSTALL_ROOT,
        }).read({
          entries: ["eslint.config.mjs", "packages/a/eslint.config.mjs"],
          resolution,
          form: "checked-javascript",
          texts: [
            ...createMjsProjectionTexts({
              declarationText: boundary.value.declarationText,
              ...paths,
            }),
            { path: "eslint.config.mjs", text: ROOT_CONFIG },
            { path: "packages/a/eslint.config.mjs", text: PACKAGE_CONFIG },
          ],
          packages: [
            { kind: "installed", name: "eslint", nodeModules: NODE_MODULES, folder },
            createHonePackage({ declarations: plugin.value.declarations }),
          ],
        });

        expect(diagnostics).toEqual({ outcome: "ok", value: [] });
      });

      it("types the default export as an array of the configs Hone writes, so using it as a string names both ways it is not one", async () => {
        const boundary = await loadEslintBoundary({ version });
        assert(boundary.outcome === "ok", "the ESLint line has a boundary");
        const plugin = await EMITTED_PLUGIN;
        assert(plugin.outcome === "ok", "the plugin's declarations are emitted");
        const paths = { old: "src/old.ts", sliceDirectory: "packages/a" } as const;
        assert(areRepoPaths(paths));

        const diagnostics = await createDefaultConsumerTypesPort({
          installRoot: INSTALL_ROOT,
        }).read({
          entries: ["misuse.ts"],
          resolution,
          form: "typescript",
          texts: [
            ...createMjsProjectionTexts({
              declarationText: boundary.value.declarationText,
              ...paths,
            }),
            {
              path: "misuse.ts",
              text: `import hone from "./hone.eslint.mjs";

export const first: string = hone[0];

export const count: string = hone.length;
`,
            },
          ],
          packages: [
            { kind: "installed", name: "eslint", nodeModules: NODE_MODULES, folder },
            createHonePackage({ declarations: plugin.value.declarations }),
          ],
        });

        expect(diagnostics).toEqual({
          outcome: "ok",
          value: [
            {
              path: "misuse.ts",
              code: 2322,
              message:
                'Type \'{ name: string; files: string[]; ignores?: string[] | undefined; plugins?: Record<string, object> | undefined; rules: Record<string, "error" | "off" | ["error", ...unknown[]]>; } | undefined\' is not assignable to type \'string\'.',
            },
            {
              path: "misuse.ts",
              code: 2322,
              message: "Type 'number' is not assignable to type 'string'.",
            },
          ],
        });
      });

      it("types the shipped plugin's default export as the plugin, not as any", async () => {
        const plugin = await EMITTED_PLUGIN;
        assert(plugin.outcome === "ok", "the plugin's declarations are emitted");

        const diagnostics = await createDefaultConsumerTypesPort({
          installRoot: INSTALL_ROOT,
        }).read({
          entries: ["plugin-misuse.ts"],
          resolution,
          form: "typescript",
          texts: [
            { path: "package.json", text: CONSUMER_PACKAGE },
            {
              path: "plugin-misuse.ts",
              text: `import hone from "${PLUGIN_SPECIFIER}";\n\nexport const name: string = hone;\n`,
            },
          ],
          packages: [
            { kind: "installed", name: "eslint", nodeModules: NODE_MODULES, folder },
            createHonePackage({ declarations: plugin.value.declarations }),
          ],
        });

        expect(diagnostics).toEqual({
          outcome: "ok",
          value: [
            {
              path: "plugin-misuse.ts",
              code: 2322,
              message: "Type 'HonePlugin' is not assignable to type 'string'.",
            },
          ],
        });
      });
    });
  },
);

describe("a ts kind projection imported as ./hone.eslint.js on the TypeScript floor", () => {
  it("compiles a .ts config for the root projection under nodenext resolution with TypeScript 4.8.4", async () => {
    const plugin = await EMITTED_PLUGIN;
    assert(plugin.outcome === "ok", "the plugin's declarations are emitted");
    const floor = typeScriptPeersNamed({
      installRoot: INSTALL_ROOT,
      installForm: "source",
      packageName: "typescript-floor",
    });
    const old = createRepoPath("src/old.ts");
    assert(old.outcome === "ok");

    const diagnostics = await createConsumerTypesPort({
      load: () => loadParsePort({ peers: floor }),
    }).read({
      entries: ["eslint.config.ts"],
      resolution: "nodenext",
      form: "typescript",
      texts: [
        { path: "package.json", text: CONSUMER_PACKAGE },
        ...createTsProjectionTexts({ directory: "", old: old.value }),
        {
          path: "eslint.config.ts",
          text: 'import hone from "./hone.eslint.js";\n\nexport default [...hone];\n',
        },
      ],
      packages: [createHonePackage({ declarations: plugin.value.declarations })],
    });

    expect(diagnostics).toEqual({ outcome: "ok", value: [] });
  });
});

describe("a ts kind projection holding a check bound at edition 3", () => {
  it.each(["bundler", "nodenext"] as const)(
    "compiles under strict and noUncheckedIndexedAccess with skipLibCheck off, reading the plugin's editions export, under %s resolution",
    async (resolution) => {
      const emitted = await createDefaultTypeScriptDeclarationPort().emit({
        sourceRoot: INSTALL_ROOT,
        entryPoints: ["src/eslint-plugin.ts", "src/namespace-plugin.ts"],
      });
      assert(emitted.outcome === "ok", "the plugin's declarations are emitted");
      const checksText = createChecksModuleText({
        kind: "ts",
        typedFiles: TS_TYPED_FILES,
        pluginImport: PLUGIN_SPECIFIER,
        namespacePluginImport: "@hailstails/hone/namespace-plugin",
        checks: [
          {
            ruleSet: TOOL_RULE_SET,
            reported: [],
            options: [{ maximum: 3 }],
            symptom: "name-off-its-casing",
            check: "naming-convention",
            ruleId: "hone/name-off-its-casing#naming-convention",
            sourceEdition: editionSchema.parse("3"),
          },
        ],
      });
      const honePackage =
        '{ "name": "@hailstails/hone", "type": "module", "exports": { "./eslint-plugin": { "types": "./src/eslint-plugin.d.ts" }, "./namespace-plugin": { "types": "./src/namespace-plugin.d.ts" } } }';

      const diagnostics = await createDefaultConsumerTypesPort({ installRoot: INSTALL_ROOT }).read({
        entries: ["hone.eslint.checks.ts"],
        resolution,
        form: "typescript",
        texts: [
          { path: "package.json", text: CONSUMER_PACKAGE },
          { path: "hone.eslint.checks.ts", text: checksText },
        ],
        packages: [
          {
            kind: "written",
            name: "@hailstails/hone",
            texts: [{ path: "package.json", text: honePackage }, ...emitted.value.declarations],
          },
        ],
      });

      expect({ checksText, diagnostics }).toEqual({
        checksText: expect.stringContaining(
          'hone_editions["3"].rules["name-off-its-casing#naming-convention"]',
        ),
        diagnostics: { outcome: "ok", value: [] },
      });
    },
  );
});
