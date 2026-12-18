import { assert, describe, expect, it, onTestFinished } from "vitest";

import type { CheckPiece } from "../../../../../application/ports/settings-sources.ts";
import {
  type CheckAddressText,
  checkNamesOf,
} from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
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
import { eslint9ToolchainModules } from "../toolchain/eslint-9/eslint-9-engine.ts";
import { eslintBoundaryFor } from "../toolchain/eslint-boundary-load.ts";
import { resolvedConfigSchema } from "../toolchain/eslint-config-schema.ts";
import { createEslintOn, type EslintClass } from "../toolchain/eslint-instance.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import {
  defaultEslintToolchainPeers,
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

const eslintClassOn = (request: {
  readonly line: (typeof ESLINT_LINES)[number];
}): Promise<EslintClass> =>
  ESLINT_MODULES[request.line].eslint().then((eslintModule) => eslintModule.ESLint);

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", "..", "..", "..", "..", ".."] }),
);

const ESLINT = "eslint" as const;

const catalogue = () =>
  readBoundCatalogue({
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
    checkSettings: {},
    edition: request.piece.editions.default,
  });

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort({});

const writeConfigurations = (request: {
  readonly scratch: AbsolutePath;
  readonly checks: readonly ProjectedCheck[];
  readonly answered: readonly AnsweredFile[];
  readonly testFiles: TestFiles;
}) => [
  directory.create({ path: request.scratch }),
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
  readonly eslintClass: EslintClass;
  readonly scratch: AbsolutePath;
  readonly file: string;
}) => {
  const resolved = await new request.eslintClass({
    cwd: request.scratch,
    overrideConfigFile: path.join({ segments: [request.scratch, "version-two.eslint.mjs"] }),
  }).calculateConfigForFile(path.join({ segments: [request.scratch, request.file] }));
  const config = resolvedConfigSchema.nonoptional().parse(resolved);
  return config.rules;
};

const lintSource = async (request: {
  readonly eslintClass: EslintClass;
  readonly boundary: EslintMajorBoundary;
  readonly scratch: AbsolutePath;
  readonly file: string;
}) => {
  const createEslint = createEslintOn(request);
  const eslint = createEslint({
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
      file: "src/legacy.ts",
      act: resolveRules,
      expected: {
        "hone/claimed-type#non-null-assertions": [
          0,
          {
            selector: "TSNonNullExpression",
            message: expect.any(String),
          },
          {
            selector: "[definite=true]",
            message: expect.any(String),
          },
        ],
        "hone/rebinding#parameter-reassignment": [0, { props: false }],
        "hone/positional-parameters#parameter-count": [2, { max: 2, countVoidThis: true }],
        "hone/test-switched-off#skipped-tests": [2],
        "hone/test-switched-off#focused-tests": [2],
        "hone/authored-class-or-this#class-keyword": [2],
        "hone/authored-class-or-this#static-members-only": expect.any(Array),
        "hone/name-off-its-casing#naming-convention": expect.any(Array),
      },
    },
    {
      name: "switches off only the answered check when its symptom has two checks",
      file: "src/skipping.test.ts",
      act: resolveRules,
      expected: {
        "hone/test-switched-off#skipped-tests": [0],
        "hone/test-switched-off#focused-tests": [2],
        "hone/claimed-type#non-null-assertions": expect.any(Array),
        "hone/rebinding#parameter-reassignment": [2, { props: false }],
        "hone/positional-parameters#parameter-count": [2, { max: 2, countVoidThis: true }],
        "hone/authored-class-or-this#class-keyword": [2],
        "hone/authored-class-or-this#static-members-only": expect.any(Array),
        "hone/name-off-its-casing#naming-convention": expect.any(Array),
      },
    },
    {
      name: "reports through the adopter config with the symptom titles",
      file: "src/kept.ts",
      act: lintSource,
      expected: [
        {
          filePath: expect.stringMatching(/src[/\\]kept\.ts$/u),
          messages: [
            {
              ruleId: "hone/test-switched-off#skipped-tests",
              line: 1,
              column: 4,
              messageId: "modifiedTest",
              message: "Test switched off: remove the skip so the test runs, or delete the test.",
            },
            {
              ruleId: "hone/claimed-type#non-null-assertions",
              line: 2,
              column: 53,
              messageId: "restrictedSyntax",
              message: expect.stringMatching(/^Claimed type: /u),
            },
            {
              ruleId: "hone/positional-parameters#parameter-count",
              line: 3,
              column: 60,
              messageId: "exceed",
              message:
                "Positional parameters: Arrow function has too many parameters (3). Maximum allowed is 2.",
            },
          ],
        },
      ],
    },
  ])("$name", async ({ file, act, expected }) => {
    const artefacts = absolutePathSchema.parse(
      path.join({ segments: [INSTALL_ROOT, "artefacts"] }),
    );
    assert(directory.create({ path: artefacts }).outcome === "ok", "the artefacts folder is made");
    const created = createFreshDirectory({ parent: artefacts, prefix: "projection-pair-" });
    assert(created.outcome === "ok", "the scratch folder is made");
    const scratch = created.value;
    onTestFinished(() => {
      const removed = directoryTree.remove({ path: scratch });
      expect(removed).toEqual({ outcome: "ok", value: undefined });
    });
    const reading = catalogue();
    assert(reading.outcome === "ok");
    assert(reading.value.held === "catalogue");
    const bind = (address: CheckAddressText): CheckBinding => {
      const names = checkNamesOf({ text: address });
      assert.isDefined(names);
      const piece = readPiece({ ruleSetRoot: INSTALL_ROOT, names, mechanism: ESLINT });
      assert(piece.outcome === "ok");
      return bindPiece({ address, piece: piece.value });
    };
    const legacy = repoPathOf("src/legacy.ts");
    const wide = repoPathOf("src/wide.ts");
    const skipping = repoPathOf("src/skipping.test.ts");
    const projected = createProjectedNamedChecks({
      checks: reading.value.catalogue.checks,
      bindings: [
        bind("claimed-type#non-null-assertions"),
        bind("name-off-its-casing#naming-convention"),
        bind("authored-class-or-this#class-keyword"),
        bind("authored-class-or-this#static-members-only"),
        bind("test-switched-off#focused-tests"),
        bind("test-switched-off#skipped-tests"),
        bind("positional-parameters#parameter-count"),
        bind("rebinding#parameter-reassignment"),
      ],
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
    const eslintClass = await eslintClassOn({ line });
    const boundary = await eslintBoundaryFor({ version: eslintClass.version });
    assert(boundary.outcome === "ok");

    const reported = await act({ eslintClass, boundary: boundary.value, scratch, file });

    expect(written).toEqual([
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
    ]);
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
      const artefacts = absolutePathSchema.parse(
        path.join({ segments: [INSTALL_ROOT, "artefacts"] }),
      );
      assert(
        directory.create({ path: artefacts }).outcome === "ok",
        "the artefacts folder is made",
      );
      const created = createFreshDirectory({ parent: artefacts, prefix: "scoped-block-" });
      assert(created.outcome === "ok", "the scratch folder is made");
      const scratch = created.value;
      onTestFinished(() => {
        const removed = directoryTree.remove({ path: scratch });
        expect(removed).toEqual({ outcome: "ok", value: undefined });
      });
      const reading = catalogue();
      assert(reading.outcome === "ok");
      assert(reading.value.held === "catalogue");
      const bind = (address: CheckAddressText, scope: CheckScope): CheckBinding => {
        const names = checkNamesOf({ text: address });
        assert.isDefined(names);
        const piece = readPiece({ ruleSetRoot: INSTALL_ROOT, names, mechanism: ESLINT });
        assert(piece.outcome === "ok");
        return { ...bindPiece({ address, piece: piece.value }), scope };
      };
      const projected = createProjectedNamedChecks({
        checks: reading.value.catalogue.checks,
        bindings: [
          bind("test-switched-off#skipped-tests", "tests"),
          bind("test-switched-off#focused-tests", "unit-tests"),
          bind("authored-class-or-this#class-keyword", "production"),
        ],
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
      const eslintClass = await eslintClassOn({ line });

      const resolved = await resolveRules({ eslintClass, scratch, file });

      expect(written).toEqual([
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
      ]);
      expect(resolved).toEqual({
        "hone/test-switched-off#skipped-tests": tests,
        "hone/test-switched-off#focused-tests": unitTests,
        "hone/authored-class-or-this#class-keyword": production,
      });
    },
  );
});
