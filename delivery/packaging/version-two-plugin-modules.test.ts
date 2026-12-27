import { assert, describe, expect, it } from "vitest";

import { isCatalogueName } from "../../src/domain/language-layer/catalogue-name.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createNamespacePluginStatements } from "../../src/infrastructure/engines/eslint/runner/config-roots/projection-steps.ts";
import {
  createNamespaceImports,
  createNamespacePluginSpecifier,
  type NamespaceRuleSource,
  type SliceOrigin,
} from "../../src/infrastructure/engines/eslint/runner/config-roots/sliced-projection.ts";
import type { NamespaceSources } from "../../src/infrastructure/engines/eslint/runner/pieces/namespace-sources.ts";
import { readNamedPiece } from "../../src/infrastructure/engines/named-piece.ts";
import type {
  EslintModulePieceSettings,
  EslintReusePieceSettings,
} from "../../src/infrastructure/engines/protocol/plugin-settings/eslint-piece-settings-types.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort, createPathPort } from "../../src/infrastructure/node/path-port.ts";
import {
  findVersionOneImports,
  mapVersionOneImportsToVersionTwo,
} from "../../src/infrastructure/upgrade/eslint-projection/version-one-imports.ts";
import { mapCheckToVersionOneNamespace } from "../../src/infrastructure/upgrade/eslint-projection/version-one-plugins.ts";
import { createPackagePlan } from "./building/package-plan.ts";
import type { ModuleExport } from "./published-manifest/published-manifest.ts";
import { PUBLIC_TYPE_ENTRIES } from "./type-declarations/package-declarations.ts";

const EXPLICIT_ANY_SETTINGS: EslintReusePieceSettings = {
  pluginNamespace: "hone-untyped-value-explicit-any",
  reuses: "typescript-eslint",
  rule: "no-explicit-any",
};

const IMPLICIT_ANY_LET_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-untyped-value-implicit-any-let",
  pluginModule: "implicit-any-let.ts",
  rule: "implicit-any-let",
};

const NON_NULL_ASSERTIONS_SETTINGS: EslintReusePieceSettings = {
  pluginNamespace: "hone-claimed-type-non-null-assertions",
  reuses: "eslint",
  rule: "no-restricted-syntax",
};

const NAMING_CONVENTION_SETTINGS = {
  pluginNamespace: "hone-name-off-its-casing-naming-convention",
  reuses: "typescript-eslint",
  reusesByEdition: { "3": "typescript-eslint-extended" },
  rule: "naming-convention",
} as const;

const FILENAME_CASE_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-name-off-its-casing-filename-case",
  pluginModule: "filename-case.ts",
  rule: "filename-case",
};

const THROW_ONLY_ERROR_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-thrown-non-error-throw-only-error",
  pluginModule: "throw-only-error.ts",
  rule: "throw-only-error",
};

const CLASS_KEYWORD_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone",
  pluginModule: "class-authoring.ts",
  rule: "no-class-authoring",
};

const STATIC_MEMBERS_ONLY_SETTINGS: EslintReusePieceSettings = {
  pluginNamespace: "hone",
  reuses: "typescript-eslint",
  rule: "no-extraneous-class",
};

const FOCUSED_TESTS_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-test-switched-off-focused-tests",
  pluginModule: "test-modifiers.ts",
  rule: "focused-tests",
};

const SKIPPED_TESTS_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-test-switched-off-focused-tests",
  pluginModule: "test-modifiers.ts",
  rule: "skipped-tests",
};

const PARAMETER_COUNT_SETTINGS: EslintReusePieceSettings = {
  pluginNamespace: "hone-positional-parameters-parameter-count",
  reuses: "typescript-eslint",
  rule: "max-params",
};

const COGNITIVE_COMPLEXITY_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-tangled-function-cognitive-complexity",
  pluginModule: "function-complexity.ts",
  rule: "cognitive-complexity",
};

const FUNCTION_LENGTH_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-tangled-function-cognitive-complexity",
  pluginModule: "function-complexity.ts",
  rule: "function-length",
};

const ELSE_AFTER_AN_EXIT_SETTINGS: EslintModulePieceSettings = {
  pluginNamespace: "hone-work-inside-a-condition-else-after-an-exit",
  pluginModule: "else-after-an-exit.ts",
  rule: "useless-else",
};

const PARAMETER_REASSIGNMENT_SETTINGS: EslintReusePieceSettings = {
  pluginNamespace: "hone-rebinding-parameter-reassignment",
  reuses: "eslint",
  rule: "no-param-reassign",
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
  it.each([
    {
      symptom: "untyped-value",
      check: "explicit-any",
      pieceRoot: "src/infrastructure/engines/eslint/untyped-value/explicit-any",
      settings: EXPLICIT_ANY_SETTINGS,
      anchor: { kind: "keyword", keyword: "any" },
      conventions: ["generated"],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "untyped-value", check: "explicit-any" },
      reported: {},
    },
    {
      symptom: "untyped-value",
      check: "implicit-any-let",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: IMPLICIT_ANY_LET_SETTINGS,
      anchor: { kind: "keyword", keyword: "let" },
      conventions: ["generated"],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "untyped-value", check: "implicit-any-let" },
      reported: {},
    },
    {
      symptom: "claimed-type",
      check: "non-null-assertions",
      pieceRoot: "src/infrastructure/engines/eslint/claimed-type/non-null-assertions",
      settings: NON_NULL_ASSERTIONS_SETTINGS,
      anchor: { kind: "keyword", keyword: "!" },
      conventions: ["generated"],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "claimed-type", check: "non-null-assertions" },
      reported: {},
    },
    {
      symptom: "name-off-its-casing",
      check: "naming-convention",
      pieceRoot: "src/infrastructure/engines/eslint/name-off-its-casing/naming-convention",
      settings: NAMING_CONVENTION_SETTINGS,
      anchor: { kind: "keyword", keyword: "identifier" },
      conventions: ["generated", "casing"],
      editions: { declared: ["1", "2", "3"], default: "1", latest: "3" },
      implementation: { symptom: "name-off-its-casing", check: "naming-convention" },
      reported: { findingSpecificsFrom: { "flagged-name": "2" } },
    },
    {
      symptom: "name-off-its-casing",
      check: "filename-case",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: FILENAME_CASE_SETTINGS,
      anchor: { kind: "file" },
      conventions: ["generated", "casing"],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "name-off-its-casing", check: "filename-case" },
      reported: {},
    },
    {
      symptom: "thrown-non-error",
      check: "throw-only-error",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: THROW_ONLY_ERROR_SETTINGS,
      anchor: { kind: "keyword", keyword: "throw" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "thrown-non-error", check: "throw-only-error" },
      reported: {},
    },
    {
      symptom: "authored-class-or-this",
      check: "class-keyword",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: CLASS_KEYWORD_SETTINGS,
      anchor: { kind: "keyword", keyword: "class" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "authored-class-or-this", check: "class-keyword" },
      reported: {},
    },
    {
      symptom: "authored-class-or-this",
      check: "static-members-only",
      pieceRoot: "src/infrastructure/engines/eslint/authored-class-or-this/static-members-only",
      settings: STATIC_MEMBERS_ONLY_SETTINGS,
      anchor: { kind: "keyword", keyword: "class" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "authored-class-or-this", check: "static-members-only" },
      reported: {},
    },
    {
      symptom: "test-switched-off",
      check: "focused-tests",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: FOCUSED_TESTS_SETTINGS,
      anchor: { kind: "keyword", keyword: "only" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "test-switched-off", check: "focused-tests" },
      reported: {},
    },
    {
      symptom: "test-switched-off",
      check: "skipped-tests",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: SKIPPED_TESTS_SETTINGS,
      anchor: { kind: "keyword", keyword: "skip" },
      conventions: [],
      editions: { declared: ["1", "2"], default: "1", latest: "2" },
      implementation: { symptom: "test-switched-off", check: "focused-tests" },
      reported: {},
    },
    {
      symptom: "positional-parameters",
      check: "parameter-count",
      pieceRoot: "src/infrastructure/engines/eslint/positional-parameters/parameter-count",
      settings: PARAMETER_COUNT_SETTINGS,
      anchor: { kind: "keyword", keyword: "function" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "positional-parameters", check: "parameter-count" },
      reported: {},
    },
    {
      symptom: "tangled-function",
      check: "cognitive-complexity",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: COGNITIVE_COMPLEXITY_SETTINGS,
      anchor: { kind: "keyword", keyword: "function" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "tangled-function", check: "cognitive-complexity" },
      reported: {},
    },
    {
      symptom: "long-function",
      check: "function-length",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: FUNCTION_LENGTH_SETTINGS,
      anchor: { kind: "keyword", keyword: "function" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "tangled-function", check: "cognitive-complexity" },
      reported: {},
    },
    {
      symptom: "work-inside-a-condition",
      check: "else-after-an-exit",
      pieceRoot: "src/infrastructure/engines/protocol/plugin-rules",
      settings: ELSE_AFTER_AN_EXIT_SETTINGS,
      anchor: { kind: "keyword", keyword: "else" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "work-inside-a-condition", check: "else-after-an-exit" },
      reported: {},
    },
    {
      symptom: "rebinding",
      check: "parameter-reassignment",
      pieceRoot: "src/infrastructure/engines/eslint/rebinding/parameter-reassignment",
      settings: PARAMETER_REASSIGNMENT_SETTINGS,
      anchor: { kind: "keyword", keyword: "=" },
      conventions: [],
      editions: { declared: ["1"], default: "1", latest: "1" },
      implementation: { symptom: "rebinding", check: "parameter-reassignment" },
      reported: {},
    },
  ])(
    "$symptom/$check enables $settings.pluginNamespace/$settings.rule",
    ({
      symptom,
      check,
      pieceRoot,
      settings,
      anchor,
      conventions,
      editions,
      implementation,
      reported,
    }) => {
      const path = createDefaultPathPort({});
      const installRoot = path.join({ segments: [import.meta.dirname, "../.."] });
      assert(isCatalogueName(symptom));
      assert(isCatalogueName(check));
      const declarationPath = path.join({
        segments: [installRoot, "src/infrastructure/engines/eslint", symptom, check, "piece.json"],
      });
      const examplesPath = path.join({
        segments: [
          installRoot,
          "src/infrastructure/content-files/rule-sets/check-examples",
          symptom,
          `${check}.examples.json`,
        ],
      });
      const pieceRootPath = path.join({ segments: [installRoot, pieceRoot] });

      const piece = readNamedPiece({
        fileText: createDefaultFileTextPort({}),
        path,
        installRoot,
        ruleSetRoot: installRoot,
        engine: "eslint",
        symptom,
        check,
      });

      expect(piece).toEqual({
        outcome: "ok",
        value: {
          anchor,
          conventions,
          declarationPath,
          declarations: {},
          editions,
          exampleOwner: { symptom, check },
          examplesPath,
          exceptions: "allowed",
          forms: {},
          implementation,
          pieceRoot: pieceRootPath,
          settings,
          ...reported,
        },
      });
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

    const plan = createPackagePlan({
      sourcePaths: [piecePath],
      pieces: [{ path: piecePath, text: read.value }],
    });

    assert(plan.outcome === "ok");
    expect(plan.value.exported).toEqual(exported);
  });

  it("exports the namespace plugin and both reused-rules entries", () => {
    const entries = PUBLIC_TYPE_ENTRIES;

    expect(entries).toEqual([
      { subpath: "eslint-plugin", source: "src/eslint-plugin.ts" },
      { subpath: "namespace-plugin", source: "src/namespace-plugin.ts" },
      { subpath: "reused-rules/eslint", source: "src/reused-eslint-rules.ts" },
      {
        subpath: "reused-rules/typescript-eslint",
        source: "src/reused-typescript-eslint-rules.ts",
      },
      {
        subpath: "reused-rules/typescript-eslint-extended",
        source: "src/reused-typescript-eslint-extended-rules.ts",
      },
      { subpath: "rule-set", source: "src/rule-set.ts" },
      { subpath: "testing", source: "src/testing.ts" },
      { subpath: "walker", source: "src/walker.ts" },
    ]);
  });
});

describe("the imports the version 1 upgrade writes over a packaged install", () => {
  it.each<VersionOneModuleRow>([
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-1/cd1/cd1.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "untyped-value#explicit-any" }),
          ),
          rule: EXPLICIT_ANY_SETTINGS.rule,
          source: { kind: "reused", reuses: EXPLICIT_ANY_SETTINGS.reuses },
        },
        {
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "untyped-value#implicit-any-let" }),
          ),
          rule: IMPLICIT_ANY_LET_SETTINGS.rule,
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
        'import piece0_create from "@hailstails/hone/namespace-plugin";\nimport piece0_0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/implicit-any-let.js";\nimport piece0_1 from "@hailstails/hone/reused-rules/typescript-eslint";\nconst piece0 = piece0_create({ namespace: "hone-cd1", plugins: [piece0_0, piece0_1], selected: {"implicit-any-let":0,"no-explicit-any":1} });\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "claimed-type#non-null-assertions" }),
          ),
          rule: NON_NULL_ASSERTIONS_SETTINGS.rule,
          source: { kind: "reused", reuses: NON_NULL_ASSERTIONS_SETTINGS.reuses },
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "name-off-its-casing#naming-convention" }),
          ),
          rule: NAMING_CONVENTION_SETTINGS.rule,
          source: { kind: "reused", reuses: NAMING_CONVENTION_SETTINGS.reuses },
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "name-off-its-casing#filename-case" }),
          ),
          rule: FILENAME_CASE_SETTINGS.rule,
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "thrown-non-error#throw-only-error" }),
          ),
          rule: THROW_ONLY_ERROR_SETTINGS.rule,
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "authored-class-or-this#class-keyword" }),
          ),
          rule: CLASS_KEYWORD_SETTINGS.rule,
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "class-authoring.js",
          },
        },
        {
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({
              check: "authored-class-or-this#static-members-only",
            }),
          ),
          rule: STATIC_MEMBERS_ONLY_SETTINGS.rule,
          source: { kind: "reused", reuses: STATIC_MEMBERS_ONLY_SETTINGS.reuses },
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
        'import piece0_create from "@hailstails/hone/namespace-plugin";\nimport piece0_0 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/class-authoring.js";\nimport piece0_1 from "@hailstails/hone/reused-rules/typescript-eslint";\nconst piece0 = piece0_create({ namespace: "hone", plugins: [piece0_0, piece0_1], selected: {"no-class-authoring":0,"no-extraneous-class":1} });\nexport default [];\n',
    },
    {
      versionOneText:
        'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-27/cd27/cd27.eslint-plugin.js";\nexport default [];\n',
      rules: [
        {
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "test-switched-off#focused-tests" }),
          ),
          rule: FOCUSED_TESTS_SETTINGS.rule,
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "test-modifiers.js",
          },
        },
        {
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "test-switched-off#skipped-tests" }),
          ),
          rule: SKIPPED_TESTS_SETTINGS.rule,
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "positional-parameters#parameter-count" }),
          ),
          rule: PARAMETER_COUNT_SETTINGS.rule,
          source: { kind: "reused", reuses: PARAMETER_COUNT_SETTINGS.reuses },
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "tangled-function#cognitive-complexity" }),
          ),
          rule: COGNITIVE_COMPLEXITY_SETTINGS.rule,
          source: {
            kind: "module",
            pieceRoot:
              "/repo/node_modules/@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules",
            pluginModule: "function-complexity.js",
          },
        },
        {
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "long-function#function-length" }),
          ),
          rule: FUNCTION_LENGTH_SETTINGS.rule,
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({
              check: "work-inside-a-condition#else-after-an-exit",
            }),
          ),
          rule: ELSE_AFTER_AN_EXIT_SETTINGS.rule,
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
          pluginNamespace: String(
            mapCheckToVersionOneNamespace({ check: "rebinding#parameter-reassignment" }),
          ),
          rule: PARAMETER_REASSIGNMENT_SETTINGS.rule,
          source: { kind: "reused", reuses: PARAMETER_REASSIGNMENT_SETTINGS.reuses },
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
      const installRoot = createAbsoluteRoot("/repo/node_modules/@hailstails/hone");
      assert(installRoot.outcome === "ok");
      const adopterFolder = createAbsoluteRoot("/repo/packages/a");
      assert(adopterFolder.outcome === "ok");
      const origin: SliceOrigin = {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        repoRoot: adopterFolder.value,
        installRoot: installRoot.value,
        install: { form: "package", root: installRoot.value, name: "@hailstails/hone" },
      };

      const imports = createNamespaceImports({
        rules,
        importingDirectory: adopterFolder.value,
        origin,
      });
      const namespacePluginSpecifier = createNamespacePluginSpecifier({
        importingDirectory: adopterFolder.value,
        origin,
      });
      assert(imports.outcome === "ok");
      assert(namespacePluginSpecifier.outcome === "ok");
      const [namespaceImport] = imports.value;
      assert(namespaceImport !== undefined);
      const plugins = createNamespacePluginStatements({
        requested: [{ namespace: namespaceImport.namespace, importName: "piece0" }],
        namespaces: imports.value,
        namespacePluginSpecifier: namespacePluginSpecifier.value,
      });

      const mapped = mapVersionOneImportsToVersionTwo({
        text: versionOneText,
        imports: findVersionOneImports({ text: versionOneText }),
        plugins,
      });

      expect({ namespaces: imports.value, namespacePluginSpecifier, mapped }).toEqual({
        namespaces,
        namespacePluginSpecifier: { outcome: "ok", value: "@hailstails/hone/namespace-plugin" },
        mapped: { outcome: "ok", value: { text: versionTwoText, droppedNamespaces: [] } },
      });
    },
  );
});
