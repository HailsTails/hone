import { assert, describe, expect, it, onTestFinished } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import type { SelectedOxlintRule } from "../selected-rule.ts";
import { runOxlintCommand } from "../toolchain/oxlint-command.ts";
import { readOxlintDiagnostics } from "../toolchain/oxlint-diagnostics.ts";
import { readOxlintToolchain } from "../toolchain/oxlint-toolchain.ts";
import { createOxlintProjection, type ProjectionRule } from "./oxlint-projection.ts";

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const directory = createDefaultDirectoryPort({});

const directoryTree = createDefaultDirectoryTreePort({});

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
  readonly edition: Edition;
}): ProjectionRule => ({
  rule: { kind: "native", id: request.id, options: [] },
  binding: bindCheck({
    ruleSet: TOOL_RULE_SET,
    engine: "oxlint",
    address: request.address,
    anchor: { kind: "keyword", keyword: "any" },
    pieceRoot: "/install/scoped",
    settings: { rule: request.id },
    checkSettings: {},
    edition: request.edition,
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

describe("the Oxlint projection's scoped overrides, under real Oxlint", () => {
  it.each([
    { file: "src/a.ts", reported: [{ code: "eslint(no-param-reassign)" }] },
    { file: "src/a.mts", reported: [{ code: "eslint(no-param-reassign)" }] },
    {
      file: "src/a.test.ts",
      reported: [{ code: "typescript(no-explicit-any)" }, { code: "eslint(max-params)" }],
    },
    {
      file: "src/a.spec.tsx",
      reported: [{ code: "typescript(no-explicit-any)" }, { code: "eslint(max-params)" }],
    },
    { file: "src/a.test.mts", reported: [] },
    { file: "src/a.integration.test.ts", reported: [{ code: "typescript(no-explicit-any)" }] },
    {
      file: "src/__tests__/a.ts",
      reported: [{ code: "typescript(no-explicit-any)" }, { code: "eslint(max-params)" }],
    },
    { file: "dist/a.test.ts", reported: [] },
    { file: "vendor/a.test.ts", reported: [] },
    {
      file: "src/vendor/a.test.ts",
      reported: [{ code: "typescript(no-explicit-any)" }, { code: "eslint(max-params)" }],
    },
  ])("reports on $file only the rules whose scope reaches it", ({ file, reported }) => {
    const artefacts = absolutePathSchema.parse(
      path.join({ segments: [INSTALL_ROOT, "artefacts"] }),
    );
    assert(directory.create({ path: artefacts }).outcome === "ok", "the artefacts folder is made");
    const created = createFreshDirectory({ parent: artefacts, prefix: "oxlint-scope-" });
    assert(created.outcome === "ok", "the scratch folder is made");
    const scratch = created.value;
    onTestFinished(() => {
      const removed = directoryTree.remove({ path: scratch });
      expect(removed).toEqual({ outcome: "ok", value: undefined });
    });
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const projectionFile = createRepoPath("hone.oxlint.json");
    assert(projectionFile.outcome === "ok");
    const cli = readOxlintToolchain({ folder: INSTALL_ROOT, peerFolders: [] });
    assert(cli.outcome === "ok");
    const projection = createOxlintProjection({
      path,
      root: scratch,
      installRoot: INSTALL_ROOT,
      scope: { directory: undefined, config: config.value, file: projectionFile.value, files: [] },
      rules: [
        createScopedRule({ ...TESTS_RULE, edition: edition.value }),
        createScopedRule({ ...UNIT_TESTS_RULE, edition: edition.value }),
        createScopedRule({ ...PRODUCTION_RULE, edition: edition.value }),
      ],
      answers: [],
      testFiles: TEST_FILES,
    });
    const written = writeScratch({ scratch, projectionText: projection.file.text, file });

    const linted = readOxlintDiagnostics({
      purpose: "lint",
      text: runOxlintCommand({
        cli: cli.value,
        folder: scratch,
        arguments: ["--config", ".oxlintrc.json", "--format=json", "--", file],
      }),
    });

    expect(written).toEqual([
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
      { outcome: "ok", value: undefined },
    ]);
    expect(linted).toMatchObject({ outcome: "ok", value: { diagnostics: reported } });
  });
});
