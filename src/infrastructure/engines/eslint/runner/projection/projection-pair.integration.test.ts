import { assert, describe, expect, it, onTestFinished } from "vitest";

import type { CheckPiece } from "../../../../../application/ports/settings-sources.ts";
import {
  type CheckAddressText,
  mapTextToCheckNames,
} from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import { bindCheck, type CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { AnsweredFile } from "../../../../../domain/runner/checks-run-report.ts";
import { DEFAULT_TEST_FILES, type TestFiles } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { readBoundCatalogue } from "../../../../content-files/symptom-catalogues/bound-catalogue.ts";
import { createCheckPieceSource } from "../../../../hone-config-file/settings-sources.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { readVersionOneAdditions } from "../../../../upgrade/version-one-clauses/version-one-additions.ts";
import { createEslintBindings } from "../pieces/eslint-binding.ts";
import { eslint9ToolchainModules } from "../toolchain/eslint-9/eslint-9-engine.ts";
import { resolvedConfigSchema } from "../toolchain/eslint-config-schema.ts";
import type { EslintToolchain } from "../toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
  type EslintToolchainModules,
} from "../toolchain/eslint-toolchain.ts";
import {
  createChecksModuleText,
  createChecksProjectionText,
  type ProjectedCheck,
} from "./checks-projection.ts";
import { createProjectedNamedChecks } from "./projected-checks.ts";

const ESLINT_LINES = ["eslint-10", "eslint-9"] as const;

const DEVELOPMENT_PEERS = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../../..`,
  installForm: "source",
});

const ESLINT_MODULES: Readonly<Record<(typeof ESLINT_LINES)[number], EslintToolchainModules>> = {
  "eslint-10": DEVELOPMENT_PEERS.modules,
  "eslint-9": eslint9ToolchainModules,
};

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", "..", "..", "..", "..", ".."] }),
);

const ESLINT = "eslint" as const;

const readCatalogue = () =>
  readBoundCatalogue({
    readAdditions: readVersionOneAdditions,
    ruleSet: "hone",
    inheritedRecordKinds: [],
    directory: createDefaultDirectoryPort({}),
    fileText,
    path,
    ruleSetRoot: INSTALL_ROOT,
    installRoot: INSTALL_ROOT,
  });

const readPiece = createCheckPieceSource({
  installRoot: INSTALL_ROOT,
  moduleExtension: ".ts",
  fileText,
  path,
});

const bindPiece = (request: {
  readonly address: CheckAddressText;
  readonly piece: CheckPiece;
}): CheckBinding =>
  bindCheck({
    address: request.address,
    ruleSet: "hone",
    engine: ESLINT,
    anchor: request.piece.anchor,
    pieceRoot: request.piece.pieceRoot,
    settings: request.piece.settings,
    settingValues: {},
    edition: request.piece.editions.default,
  });

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort();

const ARTEFACTS = absolutePathSchema.parse(path.join({ segments: [INSTALL_ROOT, "artefacts"] }));

const loadToolchain = (line: (typeof ESLINT_LINES)[number]) =>
  loadEslintToolchain({
    peers: { location: DEVELOPMENT_PEERS.location, modules: ESLINT_MODULES[line] },
  });

const ANSWERED_FILES = {
  legacy: "src/legacy.ts",
  wide: "src/wide.ts",
  skipping: "src/skipping.test.ts",
};

const WRITTEN_CONFIGURATIONS = [
  { outcome: "ok", value: undefined },
  { outcome: "ok", value: undefined },
  { outcome: "ok", value: undefined },
];

const writeConfigurations = (request: {
  readonly scratch: AbsolutePath;
  readonly checks: readonly ProjectedCheck[];
  readonly answered: readonly AnsweredFile[];
  readonly testFiles: TestFiles;
}) => [
  fileText.write({
    path: path.join({ segments: [request.scratch, "hone.eslint.checks.mjs"] }),
    text: createChecksModuleText({
      kind: "mjs",
      typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
      pluginImport: import.meta.resolve("../../../../../eslint-plugin.ts"),
      namespacePluginImport: import.meta.resolve("../../../../../namespace-plugin.ts"),
      checks: request.checks,
    }),
  }),
  fileText.write({
    path: path.join({ segments: [request.scratch, "version-two.eslint.mjs"] }),
    text: createChecksProjectionText({
      kind: "mjs",
      checksImport: "./hone.eslint.checks.mjs",
      typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
      testFiles: request.testFiles,
      sliceDirectory: undefined,
      checks: request.checks,
      answered: request.answered,
    }),
  }),
  fileText.write({
    path: path.join({ segments: [request.scratch, "adopter.eslint.mjs"] }),
    text: `import parser from "${import.meta.resolve("@typescript-eslint/parser")}";\nimport projection from "./version-two.eslint.mjs";\nexport default [{ files: ["**/*.ts"], languageOptions: { parser } }, ...projection];\n`,
  }),
];

const LINTED_SOURCE =
  'it.skip("a", () => {});\nexport const a = (b: string | undefined): string => b!;\nexport const c = (d: string, e: string, f: string): string => d + e + f;\n';

const resolveRules = async (request: {
  readonly createEslint: EslintToolchain["createEslint"];
  readonly scratch: AbsolutePath;
  readonly file: string;
}) => {
  const eslint = request.createEslint({
    options: {
      cwd: request.scratch,
      overrideConfigFile: path.join({ segments: [request.scratch, "version-two.eslint.mjs"] }),
    },
  });
  const resolved = await eslint.calculateConfigForFile({
    filePath: path.join({ segments: [request.scratch, request.file] }),
  });
  const { rules } = resolvedConfigSchema.pick({ rules: true }).strip().parse(resolved);
  return rules;
};

const lintSource = (request: {
  readonly createEslint: EslintToolchain["createEslint"];
  readonly scratch: AbsolutePath;
  readonly file: string;
}) => {
  const eslint = request.createEslint({
    options: {
      cwd: request.scratch,
      overrideConfigFile: path.join({ segments: [request.scratch, "adopter.eslint.mjs"] }),
    },
  });
  return eslint.lintText({
    code: LINTED_SOURCE,
    filePath: path.join({ segments: [request.scratch, request.file] }),
  });
};

describe.each(ESLINT_LINES)("the version 2 projection on %s", (line) => {
  it.each([
    {
      name: "switches off only the rules of symptoms answered on a file",
      file: ANSWERED_FILES.legacy,
      act: resolveRules,
      expected: {
        "hone/claimed-type#non-null-assertions": [
          0,
          { selector: "TSNonNullExpression", message: expect.any(String) },
          { selector: "[definite=true]", message: expect.any(String) },
        ],
        "hone/rebinding#parameter-reassignment": [0, { props: false }],
        "hone/positional-parameters#parameter-count": [2, { max: 2, countVoidThis: true }],
        "hone/test-switched-off#focused-tests": [2],
        "hone/test-switched-off#skipped-tests": [2],
      },
    },
    {
      name: "switches off only the answered check when its symptom has two checks",
      file: ANSWERED_FILES.skipping,
      act: resolveRules,
      expected: {
        "hone/claimed-type#non-null-assertions": [
          2,
          { selector: "TSNonNullExpression", message: expect.any(String) },
          { selector: "[definite=true]", message: expect.any(String) },
        ],
        "hone/rebinding#parameter-reassignment": [2, { props: false }],
        "hone/positional-parameters#parameter-count": [2, { max: 2, countVoidThis: true }],
        "hone/test-switched-off#focused-tests": [2],
        "hone/test-switched-off#skipped-tests": [0],
      },
    },
    {
      name: "reports through the adopter config with the symptom titles",
      file: "src/kept.ts",
      act: lintSource,
      expected: [
        {
          filePath: expect.stringMatching(/[/\\]src[/\\]kept\.ts$/u),
          messages: [
            {
              ruleId: "hone/test-switched-off#skipped-tests",
              messageId: "modifiedTest",
              line: 1,
              column: 4,
              endLine: 1,
              endColumn: 8,
              message: "Test switched off: remove the skip so the test runs, or delete the test.",
            },
            {
              ruleId: "hone/claimed-type#non-null-assertions",
              messageId: "restrictedSyntax",
              line: 2,
              column: 53,
              endLine: 2,
              endColumn: 55,
              message: expect.stringMatching(/^Claimed type: /u),
            },
            {
              ruleId: "hone/positional-parameters#parameter-count",
              messageId: "exceed",
              line: 3,
              column: 60,
              endLine: 3,
              endColumn: 62,
              message:
                "Positional parameters: Arrow function has too many parameters (3). Maximum allowed is 2.",
            },
          ],
        },
      ],
    },
  ])("$name", async ({ file, act, expected }) => {
    assert(directory.create({ path: ARTEFACTS }).outcome === "ok");
    const created = createFreshDirectory({ parent: ARTEFACTS, prefix: "projection-pair-" });
    assert(created.outcome === "ok", "the scratch folder is made");
    const scratch = created.value;
    onTestFinished(() => {
      const removed = directoryTree.remove({ path: scratch });
      expect(removed).toEqual({ outcome: "ok", value: undefined });
    });
    const reading = readCatalogue();
    assert(reading.outcome === "ok");
    assert(reading.value.held === "catalogue");
    const bind = (address: CheckAddressText): CheckBinding => {
      const names = mapTextToCheckNames({ text: address });
      assert.isDefined(names);
      const piece = readPiece({ ruleSetRoot: INSTALL_ROOT, names, mechanism: ESLINT });
      assert(piece.outcome === "ok");
      return bindPiece({ address, piece: piece.value });
    };
    const files = ANSWERED_FILES;
    assert(areRepoPaths(files));
    const { legacy, wide, skipping } = files;
    const eslintBindings = createEslintBindings({
      bindings: [
        bind("claimed-type#non-null-assertions"),
        bind("test-switched-off#focused-tests"),
        bind("test-switched-off#skipped-tests"),
        bind("positional-parameters#parameter-count"),
        bind("rebinding#parameter-reassignment"),
      ],
    });
    assert(eslintBindings.outcome === "ok");
    const projected = createProjectedNamedChecks({
      checks: reading.value.catalogue.checks,
      eslintBindings: eslintBindings.value,
    });
    assert(projected.outcome === "ok");
    const written = writeConfigurations({
      scratch,
      checks: projected.value,
      answered: [
        { ruleSet: "hone", symptom: "claimed-type", file: legacy },
        { ruleSet: "hone", symptom: "rebinding", file: legacy },
        { ruleSet: "hone", symptom: "positional-parameters", file: wide },
        { ruleSet: "hone", symptom: "test-switched-off", check: "skipped-tests", file: skipping },
      ],
      testFiles: DEFAULT_TEST_FILES,
    });

    const loaded = await loadToolchain(line);
    assert(loaded.outcome === "ok");

    const reported = await act({ createEslint: loaded.value.createEslint, scratch, file });

    expect(written).toEqual(WRITTEN_CONFIGURATIONS);
    expect(reported).toEqual(expected);
  });
});

describe.each(ESLINT_LINES)("a scoped check's block on %s", (line) => {
  it.each([
    { file: "src/a.ts", tests: [0], unitTests: [0], production: [2] },
    { file: "src/a.mts", tests: [0], unitTests: [0], production: [2] },
    { file: "src/a.test.ts", tests: [2], unitTests: [2], production: [0] },
    { file: "src/a.spec.tsx", tests: [2], unitTests: [2], production: [0] },
    { file: "src/a.test.mts", tests: [0], unitTests: [0], production: [0] },
    { file: "src/a.integration.test.ts", tests: [2], unitTests: [0], production: [0] },
    { file: "src/__tests__/a.ts", tests: [2], unitTests: [2], production: [0] },
    { file: "src/a.d.ts", tests: [0], unitTests: [0], production: [0] },
    { file: "dist/a.test.ts", tests: [0], unitTests: [0], production: [0] },
    { file: "vendor/a.test.ts", tests: [0], unitTests: [0], production: [0] },
    { file: "src/vendor/a.test.ts", tests: [2], unitTests: [2], production: [0] },
  ])(
    "sets each scope's rule on $file as the walker classifies it",
    async ({ file, tests, unitTests, production }) => {
      assert(directory.create({ path: ARTEFACTS }).outcome === "ok");
      const created = createFreshDirectory({ parent: ARTEFACTS, prefix: "scoped-block-" });
      assert(created.outcome === "ok", "the scratch folder is made");
      const scratch = created.value;
      onTestFinished(() => {
        const removed = directoryTree.remove({ path: scratch });
        expect(removed).toEqual({ outcome: "ok", value: undefined });
      });
      const reading = readCatalogue();
      assert(reading.outcome === "ok");
      assert(reading.value.held === "catalogue");
      const bind = (address: CheckAddressText, scope: CheckScope): CheckBinding => {
        const names = mapTextToCheckNames({ text: address });
        assert.isDefined(names);
        const piece = readPiece({ ruleSetRoot: INSTALL_ROOT, names, mechanism: ESLINT });
        assert(piece.outcome === "ok");
        return { ...bindPiece({ address, piece: piece.value }), scope };
      };
      const eslintBindings = createEslintBindings({
        bindings: [
          bind("test-switched-off#skipped-tests", "tests"),
          bind("test-switched-off#focused-tests", "unit-tests"),
          bind("authored-class-or-this#class-keyword", "production"),
        ],
      });
      assert(eslintBindings.outcome === "ok");
      const projected = createProjectedNamedChecks({
        checks: reading.value.catalogue.checks,
        eslintBindings: eslintBindings.value,
      });
      assert(projected.outcome === "ok");
      const written = writeConfigurations({
        scratch,
        checks: projected.value,
        answered: [],
        testFiles: {
          suffixes: ["test", "spec"],
          folders: ["__tests__"],
          integrationSuffixes: ["integration"],
        },
      });

      const loaded = await loadToolchain(line);
      assert(loaded.outcome === "ok");

      const resolved = await resolveRules({
        createEslint: loaded.value.createEslint,
        scratch,
        file,
      });

      expect(written).toEqual(WRITTEN_CONFIGURATIONS);
      expect(resolved).toEqual({
        "hone/test-switched-off#skipped-tests": tests,
        "hone/test-switched-off#focused-tests": unitTests,
        "hone/authored-class-or-this#class-keyword": production,
      });
    },
  );
});
