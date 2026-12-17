import { afterAll, assert, describe, expect, it, vi } from "vitest";

import type { ProjectionStepsOf } from "../application/ports/engine/projection-steps.ts";
import type { ProjectionRequest } from "../application/ports/engine/runner-module.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSourceOf } from "../application/ports/records/records-source-of.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { repoPathOf } from "../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import type { CheckBinding } from "../domain/runner/check-binding.ts";
import type { RunnerClause } from "../domain/runner/runner-module-types.ts";
import { DEFAULT_TEST_FILES } from "../domain/settings/test-files.ts";
import { absolutePathSchema } from "../infrastructure/content-files/absolute-path.ts";
import { createProjectionSteps } from "../infrastructure/engines/eslint/runner/config-roots/projection-steps.ts";
import {
  createChecksModuleText,
  createChecksProjectionText,
  type ProjectedCheck,
} from "../infrastructure/engines/eslint/runner/projection/checks-projection.ts";
import { createProjectedNamedChecks } from "../infrastructure/engines/eslint/runner/projection/projected-checks.ts";
import { eslint9ToolchainModules } from "../infrastructure/engines/eslint/runner/toolchain/eslint-9/eslint-9-engine.ts";
import { resolvedConfigSchema } from "../infrastructure/engines/eslint/runner/toolchain/eslint-config-schema.ts";
import {
  defaultEslintToolchainPeers,
  type EslintToolchainModules,
} from "../infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { runnerModuleAt } from "../infrastructure/engines/protocol/runner-module/runner-module-at.ts";
import { createSettingsSources } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createDefaultDirectoryTreePort } from "../infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultFileRemovalPort } from "../infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../infrastructure/node/path-port.ts";
import { mapProjectionStepsToVersionOnePort } from "../infrastructure/upgrade/eslint-projection/version-one-eslint-projection.ts";
import { createRunnerEngines } from "./runner-engines.ts";
import { createDiskSelectionRepository } from "./selection-repository.ts";
import { createVersionTwoStages } from "./version-two-stages.ts";

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort({});

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const writeScratch = (request: {
  readonly root: string;
  readonly folder: string;
  readonly name: string;
  readonly text: string;
}) => {
  const scratch = absolutePathSchema.parse(`${request.root}/${request.folder}`);
  directoryTree.remove({ path: scratch });
  directory.create({ path: scratch });
  return {
    scratch,
    written: fileText.write({ path: `${scratch}/${request.name}`, text: request.text }),
  };
};

const readResolvedConfig = async (request: {
  readonly modules: EslintToolchainModules;
  readonly scratch: AbsolutePath;
  readonly configFile: string;
  readonly file: string;
}) => {
  const { ESLint } = await request.modules.eslint();
  const eslint = new ESLint({ cwd: request.scratch, overrideConfigFile: request.configFile });
  return resolvedConfigSchema.parse(await eslint.calculateConfigForFile(request.file));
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
];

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

const VERSION_ONE_SETTINGS =
  '{\n  "version": 1,\n  "ruleSets": {},\n  "clauses": {\n    "CD-2#non-null-assertions": "eslint",\n    "CD-6#naming-convention": "eslint",\n    "CD-14#class-syntax": "eslint",\n    "CD-14#static-only-class": "eslint",\n    "CD-27#focused-tests": "eslint",\n    "CD-27#skipped-tests": "eslint",\n    "CD-40#parameter-count": "eslint",\n    "CD-44#parameter-reassignment": "eslint"\n  }\n}';

const VERSION_TWO_SETTINGS =
  '{\n  "version": 2,\n  "ruleSets": {},\n  "checks": {\n    "claimed-type#non-null-assertions": "eslint",\n    "name-off-its-casing#naming-convention": "eslint",\n    "authored-class-or-this#class-keyword": "eslint",\n    "authored-class-or-this#static-members-only": "eslint",\n    "test-switched-off#focused-tests": "eslint",\n    "test-switched-off#skipped-tests": "eslint",\n    "positional-parameters#parameter-count": "eslint",\n    "rebinding#parameter-reassignment": "eslint"\n  }\n}\n';

const readVersionOneSelection = (request: { readonly scratch: AbsolutePath }) =>
  createDiskSelectionRepository({
    repoRoot: request.scratch,
    installRoot: INSTALL_ROOT,
    moduleExtension: ".ts",
    fileText,
    path,
    selectionFile: repoPathOf("disciplines.json"),
  }).read();

const createVersionOneProjection = () => {
  const platform = {
    fileText,
    fileRemoval: createDefaultFileRemovalPort({}),
    path,
    moduleExtension: ".ts",
  } as const;
  return mapProjectionStepsToVersionOnePort(
    vi.fn<ProjectionStepsOf>().mockReturnValue(createProjectionSteps(platform)),
  )({
    ...platform,
    installRoot: INSTALL_ROOT,
    modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
    projectionFile: repoPathOf("disciplines.eslint.mjs"),
  });
};

const createVersionOneRequest = (request: {
  readonly scratch: AbsolutePath;
  readonly bindings: readonly { readonly clause: RunnerClause }[];
}): ProjectionRequest => ({
  repoRoot: request.scratch,
  installRoot: INSTALL_ROOT,
  declaredConfigRoots: [],
  trackedPaths: [],
  clauses: [
    request.bindings[0].clause,
    request.bindings[1].clause,
    request.bindings[2].clause,
    request.bindings[3].clause,
    request.bindings[4].clause,
    request.bindings[5].clause,
    request.bindings[6].clause,
    request.bindings[7].clause,
  ],
  records: [
    {
      kind: "file-carve-out",
      clause: request.bindings[0].clause.address,
      mechanism: "eslint",
      file: repoPathOf("src/legacy.ts"),
    },
    {
      kind: "authorised-location",
      clause: request.bindings[7].clause.address,
      mechanism: "eslint",
      file: repoPathOf("src/legacy.ts"),
      reason: "a reducer rebinds its accumulator",
    },
    {
      kind: "file-carve-out",
      clause: request.bindings[6].clause.address,
      mechanism: "eslint",
      file: repoPathOf("src/wide.ts"),
    },
    {
      kind: "file-carve-out",
      clause: request.bindings[5].clause.address,
      mechanism: "eslint",
      file: repoPathOf("src/skipping.test.ts"),
    },
  ],
});

const createScratchStages = (request: { readonly scratch: AbsolutePath }) =>
  createVersionTwoStages({
    ports: {
      fileText,
      path,
      directory,
      namedEngine: createRunnerEngines({ runnerModuleOf: runnerModuleAt }).namedEngine,
      settingsSourcesOf: createSettingsSources,
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      git: {
        trackedPaths: vi.fn<GitPort["trackedPaths"]>(),
        changedSince: vi.fn<GitPort["changedSince"]>(),
        textInBase: vi.fn<GitPort["textInBase"]>(),
        renamedSince: vi.fn<GitPort["renamedSince"]>(),
      },
      gitCommit: {
        readCommit: vi.fn<GitCommitPort["readCommit"]>(),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
      recordsSourceOf: vi.fn<RecordsSourceOf>(),
    },
    locations: { installRoot: INSTALL_ROOT, moduleExtension: ".ts", repoRoot: request.scratch },
  });

const createVersionTwoBindings = (request: {
  readonly selected: readonly { readonly binding: CheckBinding }[];
}): readonly CheckBinding[] => [
  request.selected[0].binding,
  request.selected[1].binding,
  request.selected[2].binding,
  request.selected[3].binding,
  request.selected[4].binding,
  request.selected[5].binding,
  request.selected[6].binding,
  request.selected[7].binding,
];

const writeVersionTwoProjection = (request: {
  readonly scratch: AbsolutePath;
  readonly checks: readonly ProjectedCheck[];
}) => [
  fileText.write({
    path: `${request.scratch}/hone.eslint.checks.mjs`,
    text: createChecksModuleText({
      kind: "mjs",
      typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
      pluginImport: import.meta.resolve("../eslint-plugin.ts"),
      namespacePluginImport: import.meta.resolve("../namespace-plugin.ts"),
      checks: request.checks,
    }),
  }),
  fileText.write({
    path: `${request.scratch}/hone.eslint.mjs`,
    text: createChecksProjectionText({
      kind: "mjs",
      checksImport: "./hone.eslint.checks.mjs",
      typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
      checks: request.checks,
      answered: [
        { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: repoPathOf("src/legacy.ts") },
        { ruleSet: TOOL_RULE_SET, symptom: "rebinding", file: repoPathOf("src/legacy.ts") },
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "positional-parameters",
          file: repoPathOf("src/wide.ts"),
        },
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: repoPathOf("src/skipping.test.ts"),
        },
      ],
    }),
  }),
];

afterAll(() => {
  directoryTree.remove({ path: ESLINT_LINES[0].versionOne });
  directoryTree.remove({ path: ESLINT_LINES[0].versionTwo });
  directoryTree.remove({ path: ESLINT_LINES[1].versionOne });
  directoryTree.remove({ path: ESLINT_LINES[1].versionTwo });
});

describe.each(ESLINT_LINES)(
  "on $line, the pair's projections",
  ({ modules, versionOne, versionTwo }) => {
    it.each(PROBED_FILES)(
      "version 1 enables the pair's rules and options on $file",
      async (expected) => {
        const { scratch, written } = writeScratch({
          root: versionOne,
          folder: expected.scratch,
          name: "disciplines.json",
          text: VERSION_ONE_SETTINGS,
        });
        assert(written.outcome === "ok");
        const selection = readVersionOneSelection({ scratch });
        assert(selection.outcome === "ok", "the pair's version 1 selection file loads");
        const projection = await createVersionOneProjection().prepare(
          createVersionOneRequest({ scratch, bindings: selection.value.bindings }),
        );
        assert(projection.outcome === "ok", "the pair's version 1 projection is written");

        const config = await readResolvedConfig({
          modules,
          scratch,
          configFile: "disciplines.eslint.mjs",
          file: expected.file,
        });
        assert.isDefined(config);

        expect(config.rules).toEqual(expected.versionOneRules);
      },
    );

    it("version 1 names the rule id it projects for each clause", async () => {
      const { scratch, written } = writeScratch({
        root: versionOne,
        folder: "inspected",
        name: "disciplines.json",
        text: VERSION_ONE_SETTINGS,
      });
      assert(written.outcome === "ok");
      const selection = readVersionOneSelection({ scratch });
      assert(selection.outcome === "ok", "the pair's version 1 selection file loads");
      const request = createVersionOneRequest({ scratch, bindings: selection.value.bindings });

      const inspection = await createVersionOneProjection().inspect(request);

      expect(inspection).toEqual({
        outcome: "ok",
        value: {
          files: [repoPathOf("disciplines.eslint.mjs")],
          clauseRuleIds: [
            { clause: request.clauses[0].address, ruleId: "hone-cd2/no-restricted-syntax" },
            { clause: request.clauses[1].address, ruleId: "hone-cd6/naming-convention" },
            { clause: request.clauses[2].address, ruleId: "hone/no-class-authoring" },
            { clause: request.clauses[3].address, ruleId: "hone/no-extraneous-class" },
            { clause: request.clauses[4].address, ruleId: "hone-cd27/focused-tests" },
            { clause: request.clauses[5].address, ruleId: "hone-cd27/skipped-tests" },
            { clause: request.clauses[6].address, ruleId: "hone-cd40/max-params" },
            { clause: request.clauses[7].address, ruleId: "hone-cd44/no-param-reassign" },
          ],
        },
      });
    });

    it.each(PROBED_FILES)(
      "version 2 enables the same rules and options on $file",
      async (expected) => {
        const { scratch, written } = writeScratch({
          root: versionTwo,
          folder: expected.scratch,
          name: "hone.config.json",
          text: VERSION_TWO_SETTINGS,
        });
        assert(written.outcome === "ok");
        const stages = createScratchStages({ scratch });
        const catalogue = stages.catalogue();
        assert(catalogue.outcome === "ok", "this repository's catalogue reads");
        const settings = stages.settings({ catalogue: catalogue.value });
        assert(settings.outcome === "ok", "the pair's version 2 settings file loads");
        const checks = createProjectedNamedChecks({
          checks: catalogue.value.checks,
          bindings: createVersionTwoBindings({ selected: settings.value.selection.selected }),
        });
        assert(checks.outcome === "ok", "the pair's version 2 checks project");
        writeVersionTwoProjection({ scratch, checks: checks.value });

        const config = await readResolvedConfig({
          modules,
          scratch,
          configFile: "hone.eslint.mjs",
          file: expected.file,
        });
        assert.isDefined(config);

        expect(config.rules).toEqual(expected.versionTwoRules);
      },
    );

    it("version 2 writes the checks module beside its projection", () => {
      const { scratch, written } = writeScratch({
        root: versionTwo,
        folder: "written",
        name: "hone.config.json",
        text: VERSION_TWO_SETTINGS,
      });
      assert(written.outcome === "ok");
      const stages = createScratchStages({ scratch });
      const catalogue = stages.catalogue();
      assert(catalogue.outcome === "ok", "this repository's catalogue reads");
      const settings = stages.settings({ catalogue: catalogue.value });
      assert(settings.outcome === "ok", "the pair's version 2 settings file loads");
      const checks = createProjectedNamedChecks({
        checks: catalogue.value.checks,
        bindings: createVersionTwoBindings({ selected: settings.value.selection.selected }),
      });
      assert(checks.outcome === "ok", "the pair's version 2 checks project");

      const made = writeVersionTwoProjection({ scratch, checks: checks.value });

      expect(made).toEqual([written, written]);
    });
  },
);
