import { assert, describe, expect, it, vi } from "vitest";

import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import { createRepoPath } from "../../../src/domain/repository/repo-path.ts";
import { createEdition } from "../../../src/domain/rule-set/create-edition.ts";
import type { CheckBinding, LintCheckBinding } from "../../../src/domain/runner/check-binding.ts";
import { absolutePathSchema } from "../../../src/infrastructure/content-files/absolute-path.ts";
import type {
  NamedChecksRunner,
  NamedChecksRunReport,
} from "../../../src/infrastructure/engines/protocol/checks/checks-runner-types.ts";
import {
  type CreateBlockRunner,
  createConfigFlagsPort,
  createFlaggedFormsPort,
} from "./flagged-forms.ts";

const REPO = absolutePathSchema.parse("/repo");

const BRANCH_BINDING = {
  address: "branch-in-a-test#test-body",
  ruleSet: "hone",
  engine: "walker",
  settings: {},
  pieceRoot: "/repo/branch-in-a-test/test-body",
  anchor: { kind: "file" },
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;

describe("createFlaggedFormsPort", () => {
  it("names the form of each hit that has a remedy", async () => {
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const block = createRepoPath("recipe-example.test.ts");
    assert(block.outcome === "ok");
    const blockRun = {
      projection: "none",
      slices: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
      hits: [
        {
          check: "branch-in-a-test#test-body",
          file: block.value,
          anchor: { line: 2, column: 1 },
          snippet: "if (a)",
          remedy: { form: "branching-with-if" },
        },
        {
          check: "branch-in-a-test#test-body",
          file: block.value,
          anchor: { line: 3, column: 1 },
          snippet: "a",
        },
      ],
      nativeExceptions: [],
      measured: [],
      inapplicable: [],
    } satisfies NamedChecksRunReport;
    const path = { join: () => "/repo/recipe-example.test.ts" };
    const run = vi
      .fn<NamedChecksRunner["run"]>()
      .mockResolvedValue({ outcome: "ok", value: blockRun });

    const named = await createFlaggedFormsPort({
      createRunner: () => ({ run }),
      path,
      repoRoot: REPO,
      blockFile: block.value,
    }).read({
      block: { kind: "typescript", source: "if (a) {}\n" },
      check: "branch-in-a-test#test-body",
      bindings: [{ ...BRANCH_BINDING, edition: tenthEdition.value }],
    });

    expect(named).toEqual({ outcome: "ok", value: ["branching-with-if"] });
  });

  it("runs only the check's newest walker edition", async () => {
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const otherEngineBinding = {
      ...BRANCH_BINDING,
      ruleSet: "hone",
      engine: "eslint",
      checkOptions: { kind: "piece" },
    } satisfies Omit<LintCheckBinding, "edition">;
    const otherCheckBinding = {
      ...BRANCH_BINDING,
      address: "rebinding#test-body",
    } satisfies Omit<CheckBinding, "edition">;
    const ninthEdition = createEdition("9");
    assert(ninthEdition.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const eleventhEdition = createEdition("11");
    assert(eleventhEdition.outcome === "ok");
    const twelfthEdition = createEdition("12");
    assert(twelfthEdition.outcome === "ok");
    const newest: CheckBinding = { ...BRANCH_BINDING, edition: tenthEdition.value };
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "broken" } }],
    });

    await createFlaggedFormsPort({
      createRunner: () => ({ run }),
      path: { join: () => "/repo/recipe-example.test.ts" },
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      block: { kind: "typescript", source: "if (a) {}\n" },
      check: "branch-in-a-test#test-body",
      bindings: [
        newest,
        { ...BRANCH_BINDING, edition: ninthEdition.value },
        { ...otherCheckBinding, edition: eleventhEdition.value },
        { ...otherEngineBinding, edition: twelfthEdition.value },
      ],
    });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      repoRoot: "/repo",
      installRoot: "/repo",
      files: ["examples/block.test.ts"],
      trackedPaths: ["examples/block.test.ts"],
      uncheckedPaths: [],
      bindings: [newest],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: expect.any(Function),
      readVendoredChanges: expect.any(Function),
    });
  });

  it("runs the walker over the block written beside the repository root", async () => {
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const binding: CheckBinding = { ...BRANCH_BINDING, edition: tenthEdition.value };
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "broken" } }],
    });
    const path = {
      join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/recipe-example.test.ts"),
    };
    const createRunner = vi.fn<CreateBlockRunner>().mockReturnValue({ run });

    await createFlaggedFormsPort({
      createRunner,
      path,
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      block: { kind: "typescript", source: "if (a) {}\n" },
      check: "branch-in-a-test#test-body",
      bindings: [binding],
    });

    expect(path.join).toHaveBeenCalledExactlyOnceWith({
      segments: ["/repo", "examples/block.test.ts"],
    });
    expect(createRunner).toHaveBeenCalledExactlyOnceWith({
      texts: [
        {
          path: "/repo/recipe-example.test.ts",
          text: 'import { assert, expect, it, vi } from "vitest";\nif (a) {}\n',
        },
      ],
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      repoRoot: "/repo",
      installRoot: "/repo",
      files: ["examples/block.test.ts"],
      trackedPaths: ["examples/block.test.ts"],
      uncheckedPaths: [],
      bindings: [binding],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: expect.any(Function),
      readVendoredChanges: expect.any(Function),
    });
  });

  it("runs the walker with the changed files unavailable, since a block has no base revision", async () => {
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const binding: CheckBinding = { ...BRANCH_BINDING, edition: tenthEdition.value };
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "broken" } }],
    });
    const path = { join: () => "/repo/recipe-example.test.ts" };

    await createFlaggedFormsPort({
      createRunner: () => ({ run }),
      path,
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      block: { kind: "typescript", source: "if (a) {}\n" },
      check: "branch-in-a-test#test-body",
      bindings: [binding],
    });
    const requestCall = run.mock.calls[0];
    assert.isDefined(requestCall);
    const [request] = requestCall;
    const changed = request.readChangedFiles();

    expect(changed).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("fails with every failure of the walker's run", async () => {
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "broken" } },
        {
          kind: "plugin-conflict",
          detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
        },
      ],
    });
    const path = {
      join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/recipe-example.test.ts"),
    };
    const createRunner = vi.fn<CreateBlockRunner>().mockReturnValue({ run });

    const named = await createFlaggedFormsPort({
      createRunner,
      path,
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      block: { kind: "typescript", source: "if (a) {}\n" },
      check: "branch-in-a-test#test-body",
      bindings: [{ ...BRANCH_BINDING, edition: tenthEdition.value }],
    });

    expect(named).toEqual({
      outcome: "failed",
      error: {
        kind: "walker-run-failed",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "broken" } },
          {
            kind: "plugin-conflict",
            detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
          },
        ],
      },
    });
  });

  it("writes every file of a config block beside the repository root", async () => {
    const blockFile = createRepoPath("recipe-example.test.ts");
    const rootConfig = createRepoPath("tsconfig.json");
    const appConfig = createRepoPath("tsconfig.app.json");
    assert(blockFile.outcome === "ok");
    assert(rootConfig.outcome === "ok");
    assert(appConfig.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/tsconfig.json")
      .mockReturnValueOnce("/repo/tsconfig.app.json");
    const createRunner = vi.fn<CreateBlockRunner>().mockReturnValue({
      run: vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
        outcome: "failed",
        error: [{ kind: "tool-failed", detail: { kind: "check-rule-missing", ruleId: "broken" } }],
      }),
    });

    await createFlaggedFormsPort({
      createRunner,
      path: { join },
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      block: {
        kind: "configs",
        files: [
          { file: rootConfig.value, text: "{ }" },
          { file: appConfig.value, text: "{}" },
        ],
      },
      check: "strictness-weakened#strict",
      bindings: [{ ...BRANCH_BINDING, edition: thirdEdition.value }],
    });

    expect(join.mock.calls).toEqual([
      [{ segments: ["/repo", "tsconfig.json"] }],
      [{ segments: ["/repo", "tsconfig.app.json"] }],
    ]);
    expect(createRunner).toHaveBeenCalledExactlyOnceWith({
      texts: [
        { path: "/repo/tsconfig.json", text: "{ }" },
        { path: "/repo/tsconfig.app.json", text: "{}" },
      ],
    });
  });

  it("runs the walker over every file of a config block, each tracked", async () => {
    const blockFile = createRepoPath("recipe-example.test.ts");
    const rootConfig = createRepoPath("tsconfig.json");
    const appConfig = createRepoPath("tsconfig.app.json");
    assert(blockFile.outcome === "ok");
    assert(rootConfig.outcome === "ok");
    assert(appConfig.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const binding: CheckBinding = { ...BRANCH_BINDING, edition: thirdEdition.value };
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "check-rule-missing", ruleId: "broken" } }],
    });

    await createFlaggedFormsPort({
      createRunner: () => ({ run }),
      path: { join: () => "/repo/tsconfig.json" },
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      block: {
        kind: "configs",
        files: [
          { file: rootConfig.value, text: "{ }" },
          { file: appConfig.value, text: "{}" },
        ],
      },
      check: "branch-in-a-test#test-body",
      bindings: [binding],
    });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      repoRoot: "/repo",
      installRoot: "/repo",
      files: ["tsconfig.json", "tsconfig.app.json"],
      trackedPaths: ["tsconfig.json", "tsconfig.app.json"],
      uncheckedPaths: [],
      bindings: [binding],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: expect.any(Function),
      readVendoredChanges: expect.any(Function),
    });
  });
});

describe("createConfigFlagsPort", () => {
  it("names each check that flags a config block, with the lines of its hits", async () => {
    const blockFile = createRepoPath("recipe-example.test.ts");
    const rootConfig = createRepoPath("tsconfig.json");
    assert(blockFile.outcome === "ok");
    assert(rootConfig.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const branch: CheckBinding = { ...BRANCH_BINDING, edition: thirdEdition.value };
    const strict: CheckBinding = { ...branch, address: "strictness-weakened#strict" };
    const file = rootConfig.value;
    const blockRun = {
      projection: "none",
      slices: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
      hits: [
        { check: "strictness-weakened#strict", file, anchor: { line: 1, column: 0 }, snippet: "a" },
        { check: "strictness-weakened#strict", file, anchor: { line: 2, column: 0 }, snippet: "b" },
        { check: "branch-in-a-test#test-body", file, anchor: { line: 1, column: 0 }, snippet: "c" },
      ],
      nativeExceptions: [],
      measured: [],
      inapplicable: [],
    } satisfies NamedChecksRunReport;
    const block = {
      recipe: "shared-strict-base-config",
      example: "a-missing-reference",
      position: 1,
      files: [{ file: rootConfig.value, text: '{ "files": [] }' }],
    } as const;

    const flagged = await createConfigFlagsPort({
      createRunner: () => ({
        run: vi
          .fn<NamedChecksRunner["run"]>()
          .mockResolvedValue({ outcome: "ok", value: blockRun }),
      }),
      path: { join: () => "/repo/tsconfig.json" },
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({ blocks: [block], bindings: [strict, branch] });

    expect(flagged).toEqual({
      outcome: "ok",
      value: [
        { block, check: "strictness-weakened#strict", lines: [1, 2] },
        { block, check: "branch-in-a-test#test-body", lines: [1] },
      ],
    });
  });

  it("runs each check's newest walker edition once over a config block", async () => {
    const blockFile = createRepoPath("recipe-example.test.ts");
    const rootConfig = createRepoPath("tsconfig.json");
    assert(blockFile.outcome === "ok");
    assert(rootConfig.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const strict: CheckBinding = {
      ...BRANCH_BINDING,
      address: "strictness-weakened#strict",
      edition: thirdEdition.value,
    };
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "check-rule-missing", ruleId: "broken" } }],
    });

    await createConfigFlagsPort({
      createRunner: () => ({ run }),
      path: { join: () => "/repo/tsconfig.json" },
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      blocks: [
        {
          recipe: "shared-strict-base-config",
          example: "a-missing-reference",
          position: 1,
          files: [{ file: rootConfig.value, text: '{ "files": [] }' }],
        },
      ],
      bindings: [{ ...strict, edition: secondEdition.value }, strict],
    });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      repoRoot: "/repo",
      installRoot: "/repo",
      files: ["tsconfig.json"],
      trackedPaths: ["tsconfig.json"],
      uncheckedPaths: [],
      bindings: [strict],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: expect.any(Function),
      readVendoredChanges: expect.any(Function),
    });
  });
});
