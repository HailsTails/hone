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
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { readCheckBindings } from "./check-bindings.ts";
import {
  type CreateBlockRunner,
  createDefaultFlaggedFormsPort,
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
  checkSettings: {},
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
      nestedConfigurations: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
      hits: [
        {
          check: "branch-in-a-test#test-body",
          file: block.value,
          anchor: { line: 2, column: 1 },
          snippet: "if (a)",
          remedy: { form: "branching-with-if", fix: "Write a test for each case." },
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
      source: "if (a) {}\n",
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
      checkOptions: { kind: "none" },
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
      error: { kind: "tool-failed", detail: "broken" },
    });
    const path = { join: () => "/repo/recipe-example.test.ts" };

    await createFlaggedFormsPort({
      createRunner: () => ({ run }),
      path,
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      source: "if (a) {}\n",
      check: "branch-in-a-test#test-body",
      bindings: [
        newest,
        { ...BRANCH_BINDING, edition: ninthEdition.value },
        { ...otherCheckBinding, edition: eleventhEdition.value },
        { ...otherEngineBinding, edition: twelfthEdition.value },
      ],
    });

    expect(run).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ bindings: [newest] }));
  });

  it("runs the walker over the block written beside the repository root", async () => {
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const binding: CheckBinding = { ...BRANCH_BINDING, edition: tenthEdition.value };
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "tool-failed", detail: "broken" },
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
      source: "if (a) {}\n",
      check: "branch-in-a-test#test-body",
      bindings: [binding],
    });

    expect(path.join).toHaveBeenCalledExactlyOnceWith({
      segments: ["/repo", "examples/block.test.ts"],
    });
    expect(createRunner).toHaveBeenCalledExactlyOnceWith({
      blockPath: "/repo/recipe-example.test.ts",
      text: 'import { assert, expect, it, vi } from "vitest";\nif (a) {}\n',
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
      readChangedFiles: expect.any(Function),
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
      error: { kind: "tool-failed", detail: "broken" },
    });
    const path = { join: () => "/repo/recipe-example.test.ts" };

    await createFlaggedFormsPort({
      createRunner: () => ({ run }),
      path,
      repoRoot: REPO,
      blockFile: blockFile.value,
    }).read({
      source: "if (a) {}\n",
      check: "branch-in-a-test#test-body",
      bindings: [binding],
    });
    const [[request]] = run.mock.calls;
    const changed = request.readChangedFiles();

    expect(changed).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("fails with the kind of the walker's failure", async () => {
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const run = vi.fn<NamedChecksRunner["run"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "tool-failed", detail: "broken" },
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
      source: "if (a) {}\n",
      check: "branch-in-a-test#test-body",
      bindings: [{ ...BRANCH_BINDING, edition: tenthEdition.value }],
    });

    expect(named).toEqual({
      outcome: "failed",
      error: "the walker run failed: tool-failed",
    });
  });
});

describe("createDefaultFlaggedFormsPort", () => {
  it("judges the block under the file name it is handed, naming no test-body form for a block file that is not a test", async () => {
    const fileText = createDefaultFileTextPort({});
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", "..", ".."] }),
    );
    const parse = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: repoRoot, installForm: "source" }),
    });
    assert(parse.outcome === "ok");
    const bindings = readCheckBindings({
      checks: [
        { name: "test-body", symptom: { name: "branch-in-a-test" }, engines: [{ name: "walker" }] },
      ],
      repoRoot,
      fileText,
      path,
    });
    assert(bindings.outcome === "ok");
    const blockFile = createRepoPath("examples/block.ts");
    assert(blockFile.outcome === "ok");
    const flaggedForms = createDefaultFlaggedFormsPort({
      parse: parse.value,
      blockFile: blockFile.value,
      repoRoot,
      fileText,
      path,
    });

    const named = await flaggedForms.read({
      source: "declare const a: boolean;\nif (a) {\n  expect(a).toBe(true);\n}\n",
      check: "branch-in-a-test#test-body",
      bindings: bindings.value,
    });

    expect(named).toEqual({ outcome: "ok", value: [] });
  });
});
