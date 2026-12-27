import { assert, describe, expect, it, onTestFinished } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { editionSchema, FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { readRule, type SelectedOxlintRule } from "../selected-rule.ts";
import { mapPrintedTextToConfig, readEffectiveChecks } from "../toolchain/configured-oxlint.ts";
import { runOxlintCommand } from "../toolchain/oxlint-command.ts";
import { runOxlintProcess } from "../toolchain/oxlint-diagnostics.ts";
import { readOxlintToolchain } from "../toolchain/oxlint-toolchain.ts";
import { createOxlintProjection, type ProjectionRule } from "./oxlint-projection.ts";

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort();

const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", "..", "..", "..", "..", ".."] }),
);

const SOURCE =
  "export const a: any = 1;\nexport const f = (b: number, c: number, d: number, e: number): number => {\n  b = c;\n  return b + d + e;\n};\n";

const ADOPTER_CONFIG =
  '{ "categories": { "correctness": "off" }, "extends": ["./hone.oxlint.json"] }\n';

const TEST_FILES = {
  suffixes: ["test", "spec"],
  folders: ["__tests__"],
  integrationSuffixes: ["integration"],
} as const;

const TESTS_RULE = {
  id: "typescript/no-explicit-any",
  address: "untyped-value#explicit-any",
  scope: "tests",
} as const;

const UNIT_TESTS_RULE = {
  id: "eslint/max-params",
  address: "positional-parameters#parameter-count",
  scope: "unit-tests",
} as const;

const PRODUCTION_RULE = {
  id: "eslint/no-param-reassign",
  address: "rebinding#parameter-reassignment",
  scope: "production",
} as const;

const createScopedRule = (request: {
  readonly id: Extract<SelectedOxlintRule, { readonly kind: "native" }>["id"];
  readonly address: CheckAddressText;
  readonly scope: CheckScope;
}): ProjectionRule => ({
  rule: { kind: "native", id: request.id, options: [] },
  binding: bindCheck({
    ruleSet: TOOL_RULE_SET,
    engine: "oxlint",
    address: request.address,
    anchor: { kind: "keyword", keyword: "any" },
    pieceRoot: "/install/scoped",
    settings: { rule: request.id },
    settingValues: {},
    edition: FIRST_EDITION,
    scope: request.scope,
  }),
});

const writeScratch = (request: {
  readonly scratch: string;
  readonly projectionText: string;
  readonly file: string;
}) => {
  const sourcePath = path.join({ segments: [request.scratch, request.file] });
  return [
    fileText.write({
      path: path.join({ segments: [request.scratch, "hone.oxlint.json"] }),
      text: request.projectionText,
    }),
    fileText.write({
      path: path.join({ segments: [request.scratch, ".oxlintrc.json"] }),
      text: ADOPTER_CONFIG,
    }),
    directory.create({ path: absolutePathSchema.parse(path.directoryOf({ path: sourcePath })) }),
    fileText.write({ path: sourcePath, text: SOURCE }),
  ];
};

const writeProjectedScratch = (request: {
  readonly scratch: AbsolutePath;
  readonly file: string;
}) => {
  const projection = createOxlintProjection({
    tsconfigs: new Map(),
    path,
    root: request.scratch,
    installRoot: INSTALL_ROOT,
    scope: {
      directory: undefined,
      config: repoPathSchema.parse(".oxlintrc.json"),
      file: repoPathSchema.parse("hone.oxlint.json"),
      files: [],
      unchecked: [],
    },
    rules: [
      createScopedRule(TESTS_RULE),
      createScopedRule(UNIT_TESTS_RULE),
      createScopedRule(PRODUCTION_RULE),
    ],
    answers: [],
    testFiles: TEST_FILES,
    generated: [],
  });
  return writeScratch({
    scratch: request.scratch,
    projectionText: projection.file.text,
    file: request.file,
  });
};

const createScratch = () => {
  const artefacts = absolutePathSchema.parse(path.join({ segments: [INSTALL_ROOT, "artefacts"] }));
  directory.create({ path: artefacts });
  return createFreshDirectory({ parent: artefacts, prefix: "oxlint-scope-" });
};

const EXPLICIT_ANY = {
  code: "typescript(no-explicit-any)",
  message: expect.any(String),
  help: expect.any(String),
  labels: expect.any(Array),
};

const MAX_PARAMS = {
  code: "eslint(max-params)",
  message: expect.any(String),
  help: expect.any(String),
  labels: expect.any(Array),
};

const PARAM_REASSIGN = {
  code: "eslint(no-param-reassign)",
  message: expect.any(String),
  help: expect.any(String),
  labels: expect.any(Array),
};

describe("the Oxlint projection's scoped overrides, under real Oxlint", () => {
  it.each([
    { file: "src/a.ts", reported: [{ ...PARAM_REASSIGN, filename: "src/a.ts" }] },
    { file: "src/a.mts", reported: [{ ...PARAM_REASSIGN, filename: "src/a.mts" }] },
    {
      file: "src/a.test.ts",
      reported: [
        { ...EXPLICIT_ANY, filename: "src/a.test.ts" },
        { ...MAX_PARAMS, filename: "src/a.test.ts" },
      ],
    },
    {
      file: "src/a.spec.tsx",
      reported: [
        { ...EXPLICIT_ANY, filename: "src/a.spec.tsx" },
        { ...MAX_PARAMS, filename: "src/a.spec.tsx" },
      ],
    },
    {
      file: "src/a.integration.test.ts",
      reported: [{ ...EXPLICIT_ANY, filename: "src/a.integration.test.ts" }],
    },
    {
      file: "src/__tests__/a.ts",
      reported: [
        { ...EXPLICIT_ANY, filename: "src/__tests__/a.ts" },
        { ...MAX_PARAMS, filename: "src/__tests__/a.ts" },
      ],
    },
    {
      file: "src/vendor/a.test.ts",
      reported: [
        { ...EXPLICIT_ANY, filename: "src/vendor/a.test.ts" },
        { ...MAX_PARAMS, filename: "src/vendor/a.test.ts" },
      ],
    },
  ])("reports on $file only the rules whose scope reaches it", ({ file, reported }) => {
    const created = createScratch();
    assert(created.outcome === "ok", "the scratch folder is made");
    const scratch = created.value;
    onTestFinished(() => {
      const removed = directoryTree.remove({ path: scratch });
      expect(removed).toEqual({ outcome: "ok", value: undefined });
    });
    const cli = readOxlintToolchain({
      folder: INSTALL_ROOT,
      peerFolders: [],
      typeNeed: "needs-no-types",
    });
    assert(cli.outcome === "ok");
    const written = writeProjectedScratch({ scratch, file });

    const linted = runOxlintProcess({
      cli: cli.value,
      folder: scratch,
      config: ".oxlintrc.json",
      options: [],
      targets: [file],
      files: [file],
      rules: 3,
      purpose: "lint",
    });

    expect(written).toEqual([
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
    ]);
    expect(linted).toEqual({ outcome: "ok", value: reported });
  });

  it.each([{ file: "src/a.test.mts" }, { file: "dist/a.test.ts" }, { file: "vendor/a.test.ts" }])(
    "reports nothing on $file, which no rule's scope reaches",
    ({ file }) => {
      const created = createScratch();
      assert(created.outcome === "ok", "the scratch folder is made");
      const scratch = created.value;
      onTestFinished(() => {
        const removed = directoryTree.remove({ path: scratch });
        expect(removed).toEqual({ outcome: "ok", value: undefined });
      });
      const cli = readOxlintToolchain({
        folder: INSTALL_ROOT,
        peerFolders: [],
        typeNeed: "needs-no-types",
      });
      assert(cli.outcome === "ok");
      const written = writeProjectedScratch({ scratch, file });

      const linted = runOxlintProcess({
        cli: cli.value,
        folder: scratch,
        config: ".oxlintrc.json",
        options: [],
        targets: [file],
        files: [file],
        rules: 3,
        purpose: "lint",
      });

      expect(written).toEqual([
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
      ]);
      expect(linted).toEqual({ outcome: "ok", value: [] });
    },
  );
});

const NAMING_NAMESPACE = "hone-name-off-its-casing-naming-convention";

const THIRD_EDITION_NAMING_BINDING = bindCheck({
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  address: "name-off-its-casing#naming-convention",
  anchor: { kind: "keyword", keyword: "identifier" },
  pieceRoot: path.join({
    segments: [import.meta.dirname, "..", "..", "name-off-its-casing", "naming-convention"],
  }),
  settings: {
    rule: "naming-convention",
    module: "naming-plugin.ts",
    moduleByEdition: { "3": "extended-naming-plugin.ts" },
    pluginNamespace: NAMING_NAMESPACE,
    peer: "typescript-eslint",
  },
  settingValues: {},
  edition: editionSchema.parse("3"),
});

describe("the Oxlint projection's per-edition plugin module, under real Oxlint", () => {
  it("loads the edition 3 module from the projection's own configuration", () => {
    const created = createScratch();
    assert(created.outcome === "ok", "the scratch folder is made");
    const scratch = created.value;
    onTestFinished(() => {
      const removed = directoryTree.remove({ path: scratch });
      expect(removed).toEqual({ outcome: "ok", value: undefined });
    });
    const cli = readOxlintToolchain({
      folder: INSTALL_ROOT,
      peerFolders: [],
      typeNeed: "needs-no-types",
    });
    assert(cli.outcome === "ok");
    const rule = readRule({ binding: THIRD_EDITION_NAMING_BINDING });
    assert(rule.outcome === "ok");
    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path,
      root: scratch,
      installRoot: INSTALL_ROOT,
      scope: {
        directory: undefined,
        config: repoPathSchema.parse(".oxlintrc.json"),
        file: repoPathSchema.parse("hone.oxlint.json"),
        files: [],
        unchecked: [],
      },
      rules: [{ binding: THIRD_EDITION_NAMING_BINDING, rule: rule.value }],
      answers: [],
      generated: [],
      testFiles: TEST_FILES,
    });
    writeScratch({ scratch, projectionText: projection.file.text, file: "src/a.ts" });

    const printed = runOxlintCommand({
      cli: cli.value,
      folder: scratch,
      arguments: ["--config", "hone.oxlint.json", "--print-config", "src/a.ts"],
    });

    assert(printed.outcome === "ok");
    const config = mapPrintedTextToConfig({ printed: printed.value });
    assert(config.outcome === "ok");
    const effective = readEffectiveChecks({
      ids: new Set([`${NAMING_NAMESPACE}/naming-convention`]),
      namespaces: new Set([NAMING_NAMESPACE]),
      config: config.value,
    });

    expect(effective.plugins).toEqual([
      { name: NAMING_NAMESPACE, specifier: expect.stringMatching(/extended-naming-plugin\.ts$/u) },
    ]);
  });

  it("keeps the edition 3 module in an adopter configuration that extends the projection", () => {
    const created = createScratch();
    assert(created.outcome === "ok", "the scratch folder is made");
    const scratch = created.value;
    onTestFinished(() => {
      const removed = directoryTree.remove({ path: scratch });
      expect(removed).toEqual({ outcome: "ok", value: undefined });
    });
    const cli = readOxlintToolchain({
      folder: INSTALL_ROOT,
      peerFolders: [],
      typeNeed: "needs-no-types",
    });
    assert(cli.outcome === "ok");
    const rule = readRule({ binding: THIRD_EDITION_NAMING_BINDING });
    assert(rule.outcome === "ok");
    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path,
      root: scratch,
      installRoot: INSTALL_ROOT,
      scope: {
        directory: undefined,
        config: repoPathSchema.parse(".oxlintrc.json"),
        file: repoPathSchema.parse("hone.oxlint.json"),
        files: [],
        unchecked: [],
      },
      rules: [{ binding: THIRD_EDITION_NAMING_BINDING, rule: rule.value }],
      answers: [],
      generated: [],
      testFiles: TEST_FILES,
    });
    writeScratch({ scratch, projectionText: projection.file.text, file: "src/a.ts" });

    const printed = runOxlintCommand({
      cli: cli.value,
      folder: scratch,
      arguments: ["--config", ".oxlintrc.json", "--print-config", "src/a.ts"],
    });

    assert(printed.outcome === "ok");
    const config = mapPrintedTextToConfig({ printed: printed.value });
    assert(config.outcome === "ok");
    const effective = readEffectiveChecks({
      ids: new Set([`${NAMING_NAMESPACE}/naming-convention`]),
      namespaces: new Set([NAMING_NAMESPACE]),
      config: config.value,
    });

    expect(effective.plugins).toEqual([
      { name: NAMING_NAMESPACE, specifier: expect.stringMatching(/extended-naming-plugin\.ts$/u) },
    ]);
  });
});
