import { assert, describe, expect, it } from "vitest";

import { isCatalogueName } from "../../src/domain/language-layer/catalogue-name.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import {
  createNamespaceImports,
  createNamespacePluginSpecifier,
  type NamespaceRuleSource,
  type SliceOrigin,
} from "../../src/infrastructure/engines/eslint/runner/config-roots/sliced-projection.ts";
import type { NamespaceSources } from "../../src/infrastructure/engines/eslint/runner/pieces/namespace-sources.ts";
import { createNamespacePluginText } from "../../src/infrastructure/engines/eslint/runner/projection/namespace-plugin-text.ts";
import { readNamedPiece } from "../../src/infrastructure/engines/named-piece.ts";
import type { EslintPieceSettings } from "../../src/infrastructure/engines/protocol/plugin-settings/eslint-piece-settings-types.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort, createPathPort } from "../../src/infrastructure/node/path-port.ts";
import {
  findVersionOneImports,
  mapVersionOneImportsToVersionTwo,
} from "../../src/infrastructure/upgrade/eslint-projection/version-one-imports.ts";
import { packagePlanOf } from "./building/package-plan.ts";
import type { ModuleExport } from "./published-manifest/published-manifest.ts";
import { PUBLIC_TYPE_ENTRIES } from "./type-declarations/package-declarations.ts";

type PieceRow = {
  readonly symptom: string;
  readonly check: string;
  readonly settings: EslintPieceSettings;
};

type PieceModuleRow = {
  readonly piecePath: string;
  readonly exported: readonly ModuleExport[];
};

type VersionOneModuleRow = {
  readonly versionOneText: string;
  readonly rules: readonly NamespaceRuleSource[];
  readonly namespaces: readonly NamespaceSources<string>[];
  readonly versionTwoText: string;
};

describe("the ESLint pieces that stand in for the version 1 plugin modules", () => {
  it.each<PieceRow>([
    {
      symptom: "untyped-value",
      check: "explicit-any",
      settings: {
        pluginNamespace: "hone-cd1",
        reuses: "typescript-eslint",
        rule: "no-explicit-any",
      },
    },
    {
      symptom: "untyped-value",
      check: "implicit-any-let",
      settings: {
        pluginNamespace: "hone-cd1",
        pluginModule: "implicit-any-let.ts",
        rule: "implicit-any-let",
      },
    },
    {
      symptom: "claimed-type",
      check: "non-null-assertions",
      settings: { pluginNamespace: "hone-cd2", reuses: "eslint", rule: "no-restricted-syntax" },
    },
    {
      symptom: "name-off-its-casing",
      check: "naming-convention",
      settings: {
        pluginNamespace: "hone-cd6",
        reuses: "typescript-eslint",
        rule: "naming-convention",
      },
    },
    {
      symptom: "name-off-its-casing",
      check: "filename-case",
      settings: {
        pluginNamespace: "hone-cd7",
        pluginModule: "filename-case.ts",
        rule: "filename-case",
      },
    },
    {
      symptom: "thrown-non-error",
      check: "throw-only-error",
      settings: {
        pluginNamespace: "hone-cd10",
        pluginModule: "throw-only-error.ts",
        rule: "throw-only-error",
      },
    },
    {
      symptom: "authored-class-or-this",
      check: "class-keyword",
      settings: {
        pluginNamespace: "hone",
        pluginModule: "class-authoring.ts",
        rule: "no-class-authoring",
      },
    },
    {
      symptom: "authored-class-or-this",
      check: "static-members-only",
      settings: {
        pluginNamespace: "hone",
        reuses: "typescript-eslint",
        rule: "no-extraneous-class",
      },
    },
    {
      symptom: "test-switched-off",
      check: "focused-tests",
      settings: {
        pluginNamespace: "hone-cd27",
        pluginModule: "test-modifiers.ts",
        rule: "focused-tests",
      },
    },
    {
      symptom: "test-switched-off",
      check: "skipped-tests",
      settings: {
        pluginNamespace: "hone-cd27",
        pluginModule: "test-modifiers.ts",
        rule: "skipped-tests",
      },
    },
    {
      symptom: "positional-parameters",
      check: "parameter-count",
      settings: { pluginNamespace: "hone-cd40", reuses: "typescript-eslint", rule: "max-params" },
    },
    {
      symptom: "tangled-function",
      check: "cognitive-complexity",
      settings: {
        pluginNamespace: "hone-cd41",
        pluginModule: "function-complexity.ts",
        rule: "cognitive-complexity",
      },
    },
    {
      symptom: "long-function",
      check: "function-length",
      settings: {
        pluginNamespace: "hone-cd41",
        pluginModule: "function-complexity.ts",
        rule: "function-length",
      },
    },
    {
      symptom: "work-inside-a-condition",
      check: "else-after-an-exit",
      settings: {
        pluginNamespace: "hone-cd42",
        pluginModule: "else-after-an-exit.ts",
        rule: "useless-else",
      },
    },
    {
      symptom: "rebinding",
      check: "parameter-reassignment",
      settings: { pluginNamespace: "hone-cd44", reuses: "eslint", rule: "no-param-reassign" },
    },
  ])(
    "$symptom/$check enables $settings.pluginNamespace/$settings.rule",
    ({ symptom, check, settings }) => {
      const path = createDefaultPathPort({});
      const installRoot = path.join({ segments: [import.meta.dirname, "../.."] });
      assert(isCatalogueName(symptom));
      assert(isCatalogueName(check));

      const piece = readNamedPiece({
        fileText: createDefaultFileTextPort({}),
        path,
        installRoot,
        ruleSetRoot: installRoot,
        mechanism: "eslint",
        symptom,
        check,
      });

      assert(piece.outcome === "ok");
      expect(piece.value.settings).toEqual(settings);
    },
  );

  it.each<PieceModuleRow>([
    {
      piecePath: "src/infrastructure/engines/eslint/untyped-value/implicit-any-let/piece.json",
      exported: [
        "src/infrastructure/engines/protocol/plugin-rules/implicit-any-let.js",
        {
          specifier:
            "src/infrastructure/engines/eslint/untyped-value/implicit-any-let/eslint-plugin.js",
          module: "src/infrastructure/engines/protocol/plugin-rules/implicit-any-let.js",
        },
      ],
    },
    {
      piecePath: "src/infrastructure/engines/eslint/name-off-its-casing/filename-case/piece.json",
      exported: [
        "src/infrastructure/engines/protocol/plugin-rules/filename-case.js",
        {
          specifier:
            "src/infrastructure/engines/eslint/name-off-its-casing/filename-case/eslint-plugin.js",
          module: "src/infrastructure/engines/protocol/plugin-rules/filename-case.js",
        },
      ],
    },
    {
      piecePath: "src/infrastructure/engines/eslint/thrown-non-error/throw-only-error/piece.json",
      exported: [
        "src/infrastructure/engines/protocol/plugin-rules/throw-only-error.js",
        {
          specifier:
            "src/infrastructure/engines/eslint/thrown-non-error/throw-only-error/eslint-plugin.js",
          module: "src/infrastructure/engines/protocol/plugin-rules/throw-only-error.js",
        },
      ],
    },
    {
      piecePath:
        "src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/piece.json",
      exported: [
        "src/infrastructure/engines/protocol/plugin-rules/class-authoring.js",
        {
          specifier:
            "src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/eslint-plugin.js",
          module: "src/infrastructure/engines/protocol/plugin-rules/class-authoring.js",
        },
      ],
    },
    {
      piecePath: "src/infrastructure/engines/eslint/test-switched-off/focused-tests/piece.json",
      exported: [
        "src/infrastructure/engines/protocol/plugin-rules/test-modifiers.js",
        {
          specifier:
            "src/infrastructure/engines/eslint/test-switched-off/focused-tests/eslint-plugin.js",
          module: "src/infrastructure/engines/protocol/plugin-rules/test-modifiers.js",
        },
      ],
    },
    {
      piecePath:
        "src/infrastructure/engines/eslint/tangled-function/cognitive-complexity/piece.json",
      exported: [
        "src/infrastructure/engines/protocol/plugin-rules/function-complexity.js",
        {
          specifier:
            "src/infrastructure/engines/eslint/tangled-function/cognitive-complexity/eslint-plugin.js",
          module: "src/infrastructure/engines/protocol/plugin-rules/function-complexity.js",
        },
      ],
    },
    {
      piecePath:
        "src/infrastructure/engines/eslint/work-inside-a-condition/else-after-an-exit/piece.json",
      exported: [
        "src/infrastructure/engines/protocol/plugin-rules/else-after-an-exit.js",
        {
          specifier:
            "src/infrastructure/engines/eslint/work-inside-a-condition/else-after-an-exit/eslint-plugin.js",
          module: "src/infrastructure/engines/protocol/plugin-rules/else-after-an-exit.js",
        },
      ],
    },
  ])("the package exports the built module $piecePath names", ({ piecePath, exported }) => {
    const path = createDefaultPathPort({});
    const installRoot = path.join({ segments: [import.meta.dirname, "../.."] });
    const read = createDefaultFileTextPort({}).read({
      path: path.join({ segments: [installRoot, piecePath] }),
    });
    assert(read.outcome === "ok");

    const plan = packagePlanOf({
      sourcePaths: [piecePath],
      pieces: [{ path: piecePath, text: read.value }],
    });

    assert(plan.outcome === "ok");
    expect(plan.value.exported).toEqual(exported);
  });

  it("exports the namespace plugin and both reused-rules entries", () => {
    const entries = PUBLIC_TYPE_ENTRIES;

    expect(entries).toEqual(
      expect.arrayContaining([
        { subpath: "namespace-plugin", source: "src/namespace-plugin.ts" },
        { subpath: "reused-rules/eslint", source: "src/reused-eslint-rules.ts" },
        {
          subpath: "reused-rules/typescript-eslint",
          source: "src/reused-typescript-eslint-rules.ts",
        },
      ]),
    );
  });
});

describe("the imports the version 1 upgrade writes over a packaged install", () => {
  it.each<VersionOneModuleRow>([
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-1/cd1/cd1.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd1",
          rule: "no-explicit-any",
          source: { kind: "reused", reuses: "typescript-eslint" },
        },
        {
          pluginNamespace: "hone-cd1",
          rule: "implicit-any-let",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "implicit-any-let.js",
          },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd1",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/implicit-any-let.js",
            "@hailstails/hone/reused-rules/typescript-eslint",
          ],
          rules: [
            { rule: "implicit-any-let", source: 0 },
            { rule: "no-explicit-any", source: 1 },
          ],
        },
      ],
      versionTwoText:
        'import piece0_create from "@hailstails/hone/namespace-plugin";\nimport piece0_0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/implicit-any-let.js";\nimport piece0_1 from "@hailstails/hone/reused-rules/typescript-eslint";\nconst piece0 = piece0_create({ namespace: "hone-cd1", rules: { "implicit-any-let": piece0_0.rules["implicit-any-let"], "no-explicit-any": piece0_1.rules["no-explicit-any"] } });\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd2",
          rule: "no-restricted-syntax",
          source: { kind: "reused", reuses: "eslint" },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd2",
          sources: ["@hailstails/hone/reused-rules/eslint"],
          rules: [{ rule: "no-restricted-syntax", source: 0 }],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/reused-rules/eslint";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-6/cd6/cd6.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd6",
          rule: "naming-convention",
          source: { kind: "reused", reuses: "typescript-eslint" },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd6",
          sources: ["@hailstails/hone/reused-rules/typescript-eslint"],
          rules: [{ rule: "naming-convention", source: 0 }],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/reused-rules/typescript-eslint";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-7/cd7/cd7.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd7",
          rule: "filename-case",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "filename-case.js",
          },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd7",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/filename-case.js",
          ],
          rules: [{ rule: "filename-case", source: 0 }],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/filename-case.js";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-10/cd10/cd10.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd10",
          rule: "throw-only-error",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "throw-only-error.js",
          },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd10",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/throw-only-error.js",
          ],
          rules: [{ rule: "throw-only-error", source: 0 }],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/throw-only-error.js";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone",
          rule: "no-class-authoring",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "class-authoring.js",
          },
        },
        {
          pluginNamespace: "hone",
          rule: "no-extraneous-class",
          source: { kind: "reused", reuses: "typescript-eslint" },
        },
      ],
      namespaces: [
        {
          namespace: "hone",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/class-authoring.js",
            "@hailstails/hone/reused-rules/typescript-eslint",
          ],
          rules: [
            { rule: "no-class-authoring", source: 0 },
            { rule: "no-extraneous-class", source: 1 },
          ],
        },
      ],
      versionTwoText:
        'import piece0_create from "@hailstails/hone/namespace-plugin";\nimport piece0_0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/class-authoring.js";\nimport piece0_1 from "@hailstails/hone/reused-rules/typescript-eslint";\nconst piece0 = piece0_create({ namespace: "hone", rules: { "no-class-authoring": piece0_0.rules["no-class-authoring"], "no-extraneous-class": piece0_1.rules["no-extraneous-class"] } });\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-27/cd27/cd27.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd27",
          rule: "focused-tests",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "test-modifiers.js",
          },
        },
        {
          pluginNamespace: "hone-cd27",
          rule: "skipped-tests",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "test-modifiers.js",
          },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd27",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/test-modifiers.js",
          ],
          rules: [
            { rule: "focused-tests", source: 0 },
            { rule: "skipped-tests", source: 0 },
          ],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/test-modifiers.js";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-40/cd40/cd40.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd40",
          rule: "max-params",
          source: { kind: "reused", reuses: "typescript-eslint" },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd40",
          sources: ["@hailstails/hone/reused-rules/typescript-eslint"],
          rules: [{ rule: "max-params", source: 0 }],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/reused-rules/typescript-eslint";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-41/cd41/cd41.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd41",
          rule: "cognitive-complexity",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "function-complexity.js",
          },
        },
        {
          pluginNamespace: "hone-cd41",
          rule: "function-length",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "function-complexity.js",
          },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd41",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/function-complexity.js",
          ],
          rules: [
            { rule: "cognitive-complexity", source: 0 },
            { rule: "function-length", source: 0 },
          ],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/function-complexity.js";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-42/cd42/cd42.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd42",
          rule: "useless-else",
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "else-after-an-exit.js",
          },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd42",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/else-after-an-exit.js",
          ],
          rules: [{ rule: "useless-else", source: 0 }],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/else-after-an-exit.js";\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-44/cd44/cd44.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: "hone-cd44",
          rule: "no-param-reassign",
          source: { kind: "reused", reuses: "eslint" },
        },
      ],
      namespaces: [
        {
          namespace: "hone-cd44",
          sources: ["@hailstails/hone/reused-rules/eslint"],
          rules: [{ rule: "no-param-reassign", source: 0 }],
        },
      ],
      versionTwoText:
        'import piece0 from "@hailstails/hone/reused-rules/eslint";\nexport default [];\n',
    },
  ])(
    "maps $versionOneText onto the packaged modules of its namespace",
    ({ versionOneText, rules, namespaces, versionTwoText }) => {
      const roots = everyOk({
        entries: ["/repo/node_modules/@hailstails/hone", "/repo/packages/a"] as const,
        resolve: createAbsoluteRoot,
      });
      assert(roots.outcome === "ok");
      const [installRoot, adopterFolder] = roots.value;
      const origin: SliceOrigin = {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        repoRoot: adopterFolder,
        installRoot,
        install: { form: "package", root: installRoot, name: "@hailstails/hone" },
      };

      const imports = createNamespaceImports({
        rules,
        importingDirectory: adopterFolder,
        origin,
      });
      const namespacePluginSpecifier = createNamespacePluginSpecifier({
        importingDirectory: adopterFolder,
        origin,
      });
      assert(imports.outcome === "ok");
      assert(namespacePluginSpecifier.outcome === "ok");
      const [namespaceImport] = imports.value;
      assert(namespaceImport !== undefined);
      const plugins = [
        {
          namespace: namespaceImport.namespace,
          importName: "piece0",
          ...createNamespacePluginText({
            namespace: namespaceImport.namespace,
            importName: "piece0",
            namespacePluginSpecifier: namespacePluginSpecifier.value,
            specifiers: namespaceImport.sources,
            rules: namespaceImport.rules,
          }),
        },
      ];
      const mapped = mapVersionOneImportsToVersionTwo({
        text: versionOneText,
        imports: findVersionOneImports({ text: versionOneText }),
        plugins,
      });

      expect({ namespaces: imports.value, namespacePluginSpecifier, mapped }).toEqual({
        namespaces,
        namespacePluginSpecifier: { outcome: "ok", value: "@hailstails/hone/namespace-plugin" },
        mapped: { outcome: "ok", value: versionTwoText },
      });
    },
  );
});
