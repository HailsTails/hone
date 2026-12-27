import { afterAll, assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { ExceptionRecord } from "../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { areRepoPaths, type RepoPaths } from "../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../domain/rule-set/upgrade/create-clause-address.ts";
import type { AnsweredFile } from "../domain/runner/checks-run-report.ts";
import { DEFAULT_TEST_FILES } from "../domain/settings/test-files.ts";
import type { RunnerClause } from "../domain/settings/upgrade/selection/selection.ts";
import { VERSION_ONE_PROJECTION_FILE_NAME } from "../domain/settings/upgrade/version-one-file-names.ts";
import { absolutePathSchema } from "../infrastructure/content-files/absolute-path.ts";
import { createProjectionSteps } from "../infrastructure/engines/eslint/runner/config-roots/projection-steps.ts";
import { createEslintBindings } from "../infrastructure/engines/eslint/runner/pieces/eslint-binding.ts";
import {
  type ProjectedCheck,
  createChecksModuleText,
  createChecksProjectionText,
} from "../infrastructure/engines/eslint/runner/projection/checks-projection.ts";
import { createProjectedNamedChecks } from "../infrastructure/engines/eslint/runner/projection/projected-checks.ts";
import { eslint9ToolchainModules } from "../infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import { resolvedConfigSchema } from "../infrastructure/engines/eslint/runner/toolchain/eslint-config-schema.ts";
import { defaultEslintToolchainPeers } from "../infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createSettingsSourcesFactory } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createDefaultDirectoryTreePort } from "../infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultFileRemovalPort } from "../infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../infrastructure/node/path-port.ts";
import { mapProjectionStepsToVersionOnePort } from "../infrastructure/upgrade/eslint-projection/version-one-eslint-projection.ts";
import { readVersionOneAdditions } from "../infrastructure/upgrade/version-one-clauses/version-one-additions.ts";
import { createDiskSelectionRepository } from "./selection-repository.ts";
import { createCatalogueStages } from "./version-two-stages.ts";

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const writeScratch = (request: {
  readonly scratch: AbsolutePath;
  readonly settings: { readonly name: string; readonly text: string };
}) => {
  directoryTree.remove({ path: request.scratch });
  directory.create({ path: request.scratch });
  return fileText.write({
    path: `${request.scratch}/${request.settings.name}`,
    text: request.settings.text,
  });
};

const ESLINT_LINES = [
  {
    line: "eslint-10",
    modules: defaultEslintToolchainPeers({ installRoot: INSTALL_ROOT, installForm: "source" })
      .modules,
    versionOne: absolutePathSchema.parse(
      path.join({ segments: [INSTALL_ROOT, "artefacts", "projection-pair-eslint-10-version-one"] }),
    ),
    versionTwo: absolutePathSchema.parse(
      path.join({ segments: [INSTALL_ROOT, "artefacts", "projection-pair-eslint-10-version-two"] }),
    ),
  },
  {
    line: "eslint-9",
    modules: eslint9ToolchainModules,
    versionOne: absolutePathSchema.parse(
      path.join({ segments: [INSTALL_ROOT, "artefacts", "projection-pair-eslint-9-version-one"] }),
    ),
    versionTwo: absolutePathSchema.parse(
      path.join({ segments: [INSTALL_ROOT, "artefacts", "projection-pair-eslint-9-version-two"] }),
    ),
  },
] as const;

const LEGACY = "src/legacy.ts";

const WIDE = "src/wide.ts";

const SKIPPING = "src/skipping.test.ts";

const NON_NULL_ASSERTIONS_ON = [
  2,
  {
    selector: "TSNonNullExpression",
    message: expect.any(String),
  },
  {
    selector: "[definite=true]",
    message: expect.any(String),
  },
];

const NON_NULL_ASSERTIONS_OFF = [
  0,
  {
    selector: "TSNonNullExpression",
    message: expect.any(String),
  },
  {
    selector: "[definite=true]",
    message: expect.any(String),
  },
];

const NAMING_CONVENTION = [
  2,
  {
    selector: [
      "objectLiteralProperty",
      "objectLiteralMethod",
      "typeProperty",
      "typeMethod",
      "classProperty",
      "classMethod",
      "accessor",
      "enumMember",
    ],
    modifiers: ["requiresQuotes"],
    format: null,
  },
  {
    selector: ["variable", "function", "parameter"],
    modifiers: ["unused"],
    format: null,
    filter: { regex: "^_", match: true },
  },
  { selector: ["variable", "parameter"], modifiers: ["destructured"], format: null },
  { selector: "import", format: null },
  {
    selector: ["classProperty", "classMethod", "accessor", "parameterProperty"],
    modifiers: ["override"],
    format: null,
  },
  {
    selector: "variable",
    modifiers: ["const"],
    format: null,
    custom: {
      regex:
        "^(?:[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*|[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))$",
      match: true,
    },
  },
  {
    selector: "variable",
    format: null,
    custom: {
      regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))?[_$]*$",
      match: true,
    },
  },
  {
    selector: "function",
    format: null,
    custom: {
      regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))?[_$]*$",
      match: true,
    },
  },
  {
    selector: "function",
    modifiers: ["global"],
    format: null,
    custom: {
      regex:
        "^[_$]*(?:[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*)|[A-Z][A-Z0-9]*)?[_$]*$",
      match: true,
    },
  },
  {
    selector: "parameter",
    format: null,
    custom: {
      regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))?[_$]*$",
      match: true,
    },
  },
  {
    selector: "typeLike",
    format: null,
    custom: {
      regex: "^[_$]*(?:[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))?[_$]*$",
      match: true,
    },
  },
  {
    selector: "enumMember",
    format: null,
    custom: { regex: "^(?:[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)$", match: true },
  },
  {
    selector: ["classProperty", "classMethod", "accessor", "parameterProperty"],
    format: null,
    custom: { regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*)?[_$]*$", match: true },
  },
  {
    selector: ["classProperty", "accessor"],
    modifiers: ["static"],
    format: null,
    custom: {
      regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)?[_$]*$",
      match: true,
    },
  },
  {
    selector: "objectLiteralProperty",
    format: null,
    custom: { regex: "^(?:[a-z0-9][A-Za-z0-9]*)$", match: true },
  },
  {
    selector: "objectLiteralMethod",
    format: null,
    custom: { regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*)?[_$]*$", match: true },
  },
  {
    selector: "typeProperty",
    format: null,
    custom: {
      regex: "^(?:[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))$",
      match: true,
    },
  },
  {
    selector: "typeMethod",
    format: null,
    custom: { regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*)?[_$]*$", match: true },
  },
  {
    selector: "import",
    modifiers: ["default"],
    format: null,
    custom: {
      regex:
        "^[_$]*(?:[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*)|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)?[_$]*$",
      match: true,
    },
  },
  {
    selector: "import",
    modifiers: ["namespace"],
    format: null,
    custom: {
      regex: "^[_$]*(?:[a-z0-9][A-Za-z0-9]*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))?[_$]*$",
      match: true,
    },
  },
];

const CLASS_KEYWORD = [2];

const STATIC_MEMBERS_ONLY = [
  2,
  {
    allowConstructorOnly: true,
    allowEmpty: true,
    allowStaticOnly: false,
    allowWithDecorator: true,
  },
];

const FOCUSED_TESTS = [2];

const SKIPPED_TESTS_ON = [2];

const SKIPPED_TESTS_OFF = [0];

const PARAMETER_COUNT_ON = [2, { max: 2, countVoidThis: true }];

const PARAMETER_COUNT_OFF = [0, { max: 2, countVoidThis: true }];

const PARAMETER_REASSIGNMENT_ON = [2, { props: false }];

const PARAMETER_REASSIGNMENT_OFF = [0, { props: false }];

const UNANSWERED_VERSION_ONE_RULES = {
  "hone-cd2/no-restricted-syntax": NON_NULL_ASSERTIONS_ON,
  "hone-cd6/naming-convention": NAMING_CONVENTION,
  "hone/no-class-authoring": CLASS_KEYWORD,
  "hone/no-extraneous-class": STATIC_MEMBERS_ONLY,
  "hone-cd27/focused-tests": FOCUSED_TESTS,
  "hone-cd27/skipped-tests": SKIPPED_TESTS_ON,
  "hone-cd40/max-params": PARAMETER_COUNT_ON,
  "hone-cd44/no-param-reassign": PARAMETER_REASSIGNMENT_ON,
};

const UNANSWERED_VERSION_TWO_RULES = {
  "hone/claimed-type#non-null-assertions": NON_NULL_ASSERTIONS_ON,
  "hone/name-off-its-casing#naming-convention": NAMING_CONVENTION,
  "hone/authored-class-or-this#class-keyword": CLASS_KEYWORD,
  "hone/authored-class-or-this#static-members-only": STATIC_MEMBERS_ONLY,
  "hone/test-switched-off#focused-tests": FOCUSED_TESTS,
  "hone/test-switched-off#skipped-tests": SKIPPED_TESTS_ON,
  "hone/positional-parameters#parameter-count": PARAMETER_COUNT_ON,
  "hone/rebinding#parameter-reassignment": PARAMETER_REASSIGNMENT_ON,
};

const LEGACY_VERSION_ONE_RULES = {
  "hone-cd2/no-restricted-syntax": NON_NULL_ASSERTIONS_OFF,
  "hone-cd6/naming-convention": NAMING_CONVENTION,
  "hone/no-class-authoring": CLASS_KEYWORD,
  "hone/no-extraneous-class": STATIC_MEMBERS_ONLY,
  "hone-cd27/focused-tests": FOCUSED_TESTS,
  "hone-cd27/skipped-tests": SKIPPED_TESTS_ON,
  "hone-cd40/max-params": PARAMETER_COUNT_ON,
  "hone-cd44/no-param-reassign": PARAMETER_REASSIGNMENT_OFF,
};

const LEGACY_VERSION_TWO_RULES = {
  "hone/claimed-type#non-null-assertions": NON_NULL_ASSERTIONS_OFF,
  "hone/name-off-its-casing#naming-convention": NAMING_CONVENTION,
  "hone/authored-class-or-this#class-keyword": CLASS_KEYWORD,
  "hone/authored-class-or-this#static-members-only": STATIC_MEMBERS_ONLY,
  "hone/test-switched-off#focused-tests": FOCUSED_TESTS,
  "hone/test-switched-off#skipped-tests": SKIPPED_TESTS_ON,
  "hone/positional-parameters#parameter-count": PARAMETER_COUNT_ON,
  "hone/rebinding#parameter-reassignment": PARAMETER_REASSIGNMENT_OFF,
};

const WIDE_VERSION_ONE_RULES = {
  "hone-cd2/no-restricted-syntax": NON_NULL_ASSERTIONS_ON,
  "hone-cd6/naming-convention": NAMING_CONVENTION,
  "hone/no-class-authoring": CLASS_KEYWORD,
  "hone/no-extraneous-class": STATIC_MEMBERS_ONLY,
  "hone-cd27/focused-tests": FOCUSED_TESTS,
  "hone-cd27/skipped-tests": SKIPPED_TESTS_ON,
  "hone-cd40/max-params": PARAMETER_COUNT_OFF,
  "hone-cd44/no-param-reassign": PARAMETER_REASSIGNMENT_ON,
};

const WIDE_VERSION_TWO_RULES = {
  "hone/claimed-type#non-null-assertions": NON_NULL_ASSERTIONS_ON,
  "hone/name-off-its-casing#naming-convention": NAMING_CONVENTION,
  "hone/authored-class-or-this#class-keyword": CLASS_KEYWORD,
  "hone/authored-class-or-this#static-members-only": STATIC_MEMBERS_ONLY,
  "hone/test-switched-off#focused-tests": FOCUSED_TESTS,
  "hone/test-switched-off#skipped-tests": SKIPPED_TESTS_ON,
  "hone/positional-parameters#parameter-count": PARAMETER_COUNT_OFF,
  "hone/rebinding#parameter-reassignment": PARAMETER_REASSIGNMENT_ON,
};

const SKIPPING_VERSION_ONE_RULES = {
  "hone-cd2/no-restricted-syntax": NON_NULL_ASSERTIONS_ON,
  "hone-cd6/naming-convention": NAMING_CONVENTION,
  "hone/no-class-authoring": CLASS_KEYWORD,
  "hone/no-extraneous-class": STATIC_MEMBERS_ONLY,
  "hone-cd27/focused-tests": FOCUSED_TESTS,
  "hone-cd27/skipped-tests": SKIPPED_TESTS_OFF,
  "hone-cd40/max-params": PARAMETER_COUNT_ON,
  "hone-cd44/no-param-reassign": PARAMETER_REASSIGNMENT_ON,
};

const SKIPPING_VERSION_TWO_RULES = {
  "hone/claimed-type#non-null-assertions": NON_NULL_ASSERTIONS_ON,
  "hone/name-off-its-casing#naming-convention": NAMING_CONVENTION,
  "hone/authored-class-or-this#class-keyword": CLASS_KEYWORD,
  "hone/authored-class-or-this#static-members-only": STATIC_MEMBERS_ONLY,
  "hone/test-switched-off#focused-tests": FOCUSED_TESTS,
  "hone/test-switched-off#skipped-tests": SKIPPED_TESTS_OFF,
  "hone/positional-parameters#parameter-count": PARAMETER_COUNT_ON,
  "hone/rebinding#parameter-reassignment": PARAMETER_REASSIGNMENT_ON,
};

const PROBED_FILES = [
  {
    file: "src/kept.ts",
    scratch: "kept",
    versionOneRules: UNANSWERED_VERSION_ONE_RULES,
    versionTwoRules: UNANSWERED_VERSION_TWO_RULES,
  },
  {
    file: "src/legacy.ts",
    scratch: "legacy",
    versionOneRules: LEGACY_VERSION_ONE_RULES,
    versionTwoRules: LEGACY_VERSION_TWO_RULES,
  },
  {
    file: "src/wide.ts",
    scratch: "wide",
    versionOneRules: WIDE_VERSION_ONE_RULES,
    versionTwoRules: WIDE_VERSION_TWO_RULES,
  },
  {
    file: "src/view.tsx",
    scratch: "view",
    versionOneRules: UNANSWERED_VERSION_ONE_RULES,
    versionTwoRules: UNANSWERED_VERSION_TWO_RULES,
  },
  {
    file: "tools/build.mts",
    scratch: "build",
    versionOneRules: UNANSWERED_VERSION_ONE_RULES,
    versionTwoRules: UNANSWERED_VERSION_TWO_RULES,
  },
  {
    file: "index.cts",
    scratch: "index",
    versionOneRules: UNANSWERED_VERSION_ONE_RULES,
    versionTwoRules: UNANSWERED_VERSION_TWO_RULES,
  },
  {
    file: "packages/web/src/deep/kept.ts",
    scratch: "deep-kept",
    versionOneRules: UNANSWERED_VERSION_ONE_RULES,
    versionTwoRules: UNANSWERED_VERSION_TWO_RULES,
  },
  {
    file: "src/skipping.test.ts",
    scratch: "skipping",
    versionOneRules: SKIPPING_VERSION_ONE_RULES,
    versionTwoRules: SKIPPING_VERSION_TWO_RULES,
  },
];

const PROJECTION_FILES = { legacy: LEGACY, wide: WIDE, skipping: SKIPPING };

afterAll(() => {
  directoryTree.remove({ path: ESLINT_LINES[0].versionOne });
  directoryTree.remove({ path: ESLINT_LINES[0].versionTwo });
  directoryTree.remove({ path: ESLINT_LINES[1].versionOne });
  directoryTree.remove({ path: ESLINT_LINES[1].versionTwo });
});

describe.each(ESLINT_LINES)(
  "on $line, the pair's projections",
  ({ modules, versionOne, versionTwo }) => {
    const readConfig = async (request: {
      readonly scratch: AbsolutePath;
      readonly projectionFile: string;
      readonly file: string;
    }) => {
      const { ESLint } = await modules.eslint();
      const eslint = new ESLint({
        cwd: request.scratch,
        overrideConfigFile: request.projectionFile,
      });
      return resolvedConfigSchema.parse(await eslint.calculateConfigForFile(request.file));
    };

    const versionOneSettings = {
      name: "disciplines.json",
      text: '{\n  "version": 1,\n  "ruleSets": {},\n  "clauses": {\n    "CD-2#non-null-assertions": "eslint",\n    "CD-6#naming-convention": "eslint",\n    "CD-14#class-syntax": "eslint",\n    "CD-14#static-only-class": "eslint",\n    "CD-27#focused-tests": "eslint",\n    "CD-27#skipped-tests": "eslint",\n    "CD-40#parameter-count": "eslint",\n    "CD-44#parameter-reassignment": "eslint"\n  }\n}',
    };

    const versionOneFiles = {
      ...PROJECTION_FILES,
      selectionFile: versionOneSettings.name,
      projectionFile: VERSION_ONE_PROJECTION_FILE_NAME,
    };

    const createVersionOneRecords = (request: {
      readonly nonNull: ClauseAddress;
      readonly reassign: ClauseAddress;
      readonly count: ClauseAddress;
      readonly skip: ClauseAddress;
      readonly files: RepoPaths<keyof typeof PROJECTION_FILES>;
    }): readonly ExceptionRecord[] => {
      const { legacy, wide, skipping } = request.files;
      return [
        {
          kind: "file-carve-out",
          clause: request.nonNull,
          mechanism: "eslint",
          file: legacy,
        },
        {
          kind: "authorised-location",
          clause: request.reassign,
          mechanism: "eslint",
          file: legacy,
          reason: "a reducer rebinds its accumulator",
        },
        { kind: "file-carve-out", clause: request.count, mechanism: "eslint", file: wide },
        { kind: "file-carve-out", clause: request.skip, mechanism: "eslint", file: skipping },
      ];
    };

    const createAnsweredFiles = (
      files: RepoPaths<keyof typeof PROJECTION_FILES>,
    ): readonly AnsweredFile[] => {
      const { legacy, wide, skipping } = files;
      return [
        { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: legacy },
        { ruleSet: TOOL_RULE_SET, symptom: "rebinding", file: legacy },
        { ruleSet: TOOL_RULE_SET, symptom: "positional-parameters", file: wide },
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: skipping,
        },
      ];
    };

    const versionTwoSettings = {
      name: "hone.config.json",
      text: '{\n  "version": 2,\n  "ruleSets": {},\n  "checks": {\n    "claimed-type#non-null-assertions": "eslint",\n    "name-off-its-casing#naming-convention": "eslint",\n    "authored-class-or-this#class-keyword": "eslint",\n    "authored-class-or-this#static-members-only": "eslint",\n    "test-switched-off#focused-tests": "eslint",\n    "test-switched-off#skipped-tests": "eslint",\n    "positional-parameters#parameter-count": "eslint",\n    "rebinding#parameter-reassignment": "eslint"\n  }\n}\n',
    };

    const writeProjection = (request: {
      readonly scratch: AbsolutePath;
      readonly projectionFile: RepoPath;
      readonly clauses: readonly RunnerClause[];
      readonly records: readonly ExceptionRecord[];
    }) => {
      const versionOneProjectionOf = mapProjectionStepsToVersionOnePort(createProjectionSteps);
      const port = versionOneProjectionOf({
        fileText,
        fileRemoval: createDefaultFileRemovalPort({}),
        path,
        moduleExtension: ".ts",
        installRoot: INSTALL_ROOT,
        modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
        projectionFile: request.projectionFile,
      });
      return port.prepare({
        repoRoot: request.scratch,
        installRoot: INSTALL_ROOT,
        declaredConfigRoots: [],
        trackedPaths: [],
        clauses: request.clauses,
        records: request.records,
      });
    };

    const readSelection = (scratch: AbsolutePath, selectionFile: RepoPath) => {
      return createDiskSelectionRepository({
        repoRoot: scratch,
        installRoot: INSTALL_ROOT,
        moduleExtension: ".ts",
        fileText,
        path,
        selectionFile,
      }).read();
    };

    const writeChecksProjection = (request: {
      readonly scratch: AbsolutePath;
      readonly checks: readonly ProjectedCheck[];
      readonly answered: readonly AnsweredFile[];
    }) => {
      const { scratch, checks, answered } = request;
      const checksText = createChecksModuleText({
        kind: "mjs",
        typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
        pluginImport: import.meta.resolve("../eslint-plugin.ts"),
        namespacePluginImport: import.meta.resolve("../namespace-plugin.ts"),
        checks,
      });
      const text = createChecksProjectionText({
        kind: "mjs",
        checksImport: "./hone.eslint.checks.mjs",
        typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
        testFiles: DEFAULT_TEST_FILES,
        sliceDirectory: undefined,
        checks,
        answered,
      });
      return [
        fileText.write({ path: `${scratch}/hone.eslint.checks.mjs`, text: checksText }),
        fileText.write({ path: `${scratch}/hone.eslint.mjs`, text }),
      ];
    };

    it.each(PROBED_FILES)(
      "version 1 enables the pair's rules and options on $file",
      async (expected) => {
        const nonNull = createClauseAddress("CD-2#non-null-assertions");
        assert(nonNull.outcome === "ok");
        const reassign = createClauseAddress("CD-44#parameter-reassignment");
        assert(reassign.outcome === "ok");
        const count = createClauseAddress("CD-40#parameter-count");
        assert(count.outcome === "ok");
        const skip = createClauseAddress("CD-27#skipped-tests");
        assert(skip.outcome === "ok");
        assert(areRepoPaths(versionOneFiles));
        const { projectionFile } = versionOneFiles;
        const records = createVersionOneRecords({
          nonNull: nonNull.value,
          reassign: reassign.value,
          count: count.value,
          skip: skip.value,
          files: versionOneFiles,
        });
        const scratch = absolutePathSchema.parse(`${versionOne}/${expected.scratch}`);
        const written = writeScratch({ scratch, settings: versionOneSettings });
        assert(written.outcome === "ok");
        const selection = readSelection(scratch, versionOneFiles.selectionFile);
        assert(selection.outcome === "ok", "the pair's version 1 selection file loads");
        const [first, second, third, fourth, fifth, sixth, seventh, eighth] =
          selection.value.bindings;
        assert.isDefined(first);
        assert.isDefined(second);
        assert.isDefined(third);
        assert.isDefined(fourth);
        assert.isDefined(fifth);
        assert.isDefined(sixth);
        assert.isDefined(seventh);
        assert.isDefined(eighth);
        const clauses = [
          first.clause,
          second.clause,
          third.clause,
          fourth.clause,
          fifth.clause,
          sixth.clause,
          seventh.clause,
          eighth.clause,
        ];
        const projection = await writeProjection({ scratch, projectionFile, clauses, records });
        assert(projection.outcome === "ok", "the pair's version 1 projection is written");

        const config = await readConfig({ scratch, projectionFile, file: expected.file });

        assert.isDefined(config);
        expect(selection.value.bindings).toHaveLength(8);
        expect(projection.value).toEqual([{ path: "disciplines.eslint.mjs", effect: "written" }]);
        expect(config.rules).toEqual(expected.versionOneRules);
      },
    );

    it.each(PROBED_FILES)(
      "version 2 enables the same rules and options on $file",
      async (expected) => {
        const scratch = absolutePathSchema.parse(`${versionTwo}/${expected.scratch}`);
        const written = writeScratch({ scratch, settings: versionTwoSettings });
        assert(written.outcome === "ok");
        assert(areRepoPaths(PROJECTION_FILES));
        const answered = createAnsweredFiles(PROJECTION_FILES);
        const sources = createSettingsSourcesFactory({ readAdditions: readVersionOneAdditions });
        const stages = createCatalogueStages({
          ports: { fileText, path, directory, settingsSourcesOf: sources },
          locations: { installRoot: INSTALL_ROOT, moduleExtension: ".ts", repoRoot: scratch },
        });
        const catalogue = stages.catalogue();
        assert(catalogue.outcome === "ok", "this repository's catalogue reads");
        const settings = stages.settings({ catalogue: catalogue.value });
        assert(settings.outcome === "ok", "the version 2 settings file loads");
        const [first, second, third, fourth, fifth, sixth, seventh, eighth] =
          settings.value.selection.selected;
        assert.isDefined(first);
        assert.isDefined(second);
        assert.isDefined(third);
        assert.isDefined(fourth);
        assert.isDefined(fifth);
        assert.isDefined(sixth);
        assert.isDefined(seventh);
        assert.isDefined(eighth);
        const bindings = [
          first.binding,
          second.binding,
          third.binding,
          fourth.binding,
          fifth.binding,
          sixth.binding,
          seventh.binding,
          eighth.binding,
        ];
        const eslintBindings = createEslintBindings({ bindings });
        assert(eslintBindings.outcome === "ok");
        const selected = createProjectedNamedChecks({
          checks: catalogue.value.checks,
          eslintBindings: eslintBindings.value,
        });
        assert(selected.outcome === "ok");
        const done = { outcome: "ok", value: undefined };
        const made = writeChecksProjection({ scratch, checks: selected.value, answered });
        const projectionFile = "hone.eslint.mjs";

        const config = await readConfig({ scratch, projectionFile, file: expected.file });

        assert.isDefined(config);
        expect(settings.value.selection.selected).toHaveLength(8);
        expect(made).toEqual([done, done]);
        expect(config.rules).toEqual(expected.versionTwoRules);
      },
    );
  },
);
