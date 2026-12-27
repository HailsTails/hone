import { assert, describe, expect, it, onTestFinished } from "vitest";

import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { runOxlintProcess } from "../toolchain/oxlint-diagnostics.ts";
import { createOxlintProjection } from "./oxlint-projection.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);

const CLI = `${INSTALL_ROOT}/node_modules/oxlint/bin/oxlint`;

const SOURCE = "const load = async (): Promise<number> => 1;\nload();\n";

const FLOATING_PROMISES = {
  rule: { kind: "typed", id: "typescript/no-floating-promises", options: [] },
  binding: bindCheck({
    ruleSet: TOOL_RULE_SET,
    engine: "oxlint",
    address: "unhandled-promise#floating",
    anchor: { kind: "keyword", keyword: "async" },
    pieceRoot: "/install/floating",
    settings: { rule: "typescript/no-floating-promises" },
    settingValues: {},
    edition: FIRST_EDITION,
  }),
} as const;

const directories = createDefaultDirectoryPort({});

const fileText = createDefaultFileTextPort({});

const directoryTree = createDefaultDirectoryTreePort();

const createScratch = () => {
  const artefacts = absolutePathSchema.parse(`${INSTALL_ROOT}/artefacts`);
  directories.create({ path: artefacts });
  return createFreshDirectory({ parent: artefacts, prefix: "typed-projection-" });
};

const createProjectionText = (root: string): string =>
  createOxlintProjection({
    tsconfigs: new Map(),
    path: createDefaultPathPort({}),
    root,
    installRoot: INSTALL_ROOT,
    scope: {
      directory: undefined,
      config: repoPathSchema.parse(".oxlintrc.json"),
      file: repoPathSchema.parse("hone.oxlint.json"),
      files: [repoPathSchema.parse("src/a.ts")],
      unchecked: [repoPathSchema.parse("legacy/a.ts")],
    },
    rules: [FLOATING_PROMISES],
    answers: [],
    testFiles: DEFAULT_TEST_FILES,
    generated: [],
  }).file.text;

const writeRepository = (request: { readonly root: string; readonly options: string }) => {
  const { root, options } = request;
  return [
    directories.create({ path: absolutePathSchema.parse(`${root}/src`) }),
    directories.create({ path: absolutePathSchema.parse(`${root}/legacy`) }),
    fileText.write({ path: `${root}/tsconfig.json`, text: "{}" }),
    fileText.write({
      path: `${root}/.oxlintrc.json`,
      text: `{"categories":{"correctness":"off"},"extends":["./hone.oxlint.json"],"options":${options}}`,
    }),
    fileText.write({ path: `${root}/hone.oxlint.json`, text: createProjectionText(root) }),
    fileText.write({ path: `${root}/src/a.ts`, text: SOURCE }),
    fileText.write({ path: `${root}/legacy/a.ts`, text: SOURCE }),
  ];
};

const STEP = { outcome: "ok", value: undefined };

const WRITTEN = [STEP, STEP, STEP, STEP, STEP, STEP, STEP];

const FILES = ["src/a.ts", "legacy/a.ts"];

describe("the Oxlint projection of a rule that needs types, under real Oxlint", () => {
  it("makes the adopter's own lint report it, only where Hone judges it", () => {
    const scratch = createScratch();
    assert(scratch.outcome === "ok");
    const root = scratch.value;
    onTestFinished(() => {
      directoryTree.remove({ path: root });
    });
    const written = writeRepository({ root, options: "{}" });

    const linted = runOxlintProcess({
      cli: CLI,
      folder: root,
      config: ".oxlintrc.json",
      options: [],
      targets: FILES,
      files: FILES,
      rules: 1,
      purpose: "lint",
    });

    expect(written).toEqual(WRITTEN);
    expect(linted).toEqual({
      outcome: "ok",
      value: [
        {
          code: "typescript(no-floating-promises)",
          filename: "src/a.ts",
          message: expect.any(String),
          help: expect.any(String),
          labels: expect.any(Array),
        },
      ],
    });
  });

  it("leaves types off when the adopter's root configuration says so", () => {
    const scratch = createScratch();
    assert(scratch.outcome === "ok");
    const root = scratch.value;
    onTestFinished(() => {
      directoryTree.remove({ path: root });
    });
    const written = writeRepository({ root, options: '{"typeAware":false}' });

    const linted = runOxlintProcess({
      cli: CLI,
      folder: root,
      config: ".oxlintrc.json",
      options: [],
      targets: FILES,
      files: FILES,
      rules: 0,
      purpose: "lint",
    });

    expect(written).toEqual(WRITTEN);
    expect(linted).toEqual({ outcome: "ok", value: [] });
  });
});
