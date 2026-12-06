import { assert, describe, expect, it, vi } from "vitest";

import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import { repoPathOf } from "../../../src/domain/repository/repo-path-of.ts";
import { createEdition } from "../../../src/domain/rule-set/create-edition.ts";
import type { CheckBinding, LintCheckBinding } from "../../../src/domain/runner/check-binding.ts";
import { absolutePathSchema } from "../../../src/infrastructure/content-files/absolute-path.ts";
import type {
  NamedChecksRunner,
  NamedChecksRunReport,
} from "../../../src/infrastructure/engines/protocol/checks/checks-runner-types.ts";
import { type CreateBlockRunner, createFlaggedFormsPort } from "./flagged-forms.ts";

const REPO = absolutePathSchema.parse("/repo");
const BLOCK = repoPathOf("recipe-example.test.ts");

const BRANCH_BINDING = {
  address: "branch-in-a-test#test-body",
  ruleSet: "hone",
  engine: "walker",
  settings: {},
  pieceRoot: "/repo/branch-in-a-test/test-body",
  anchor: { kind: "file" },
  checkSettings: {},
} satisfies Omit<CheckBinding, "edition">;

const OTHER_CHECK_BINDING = {
  ...BRANCH_BINDING,
  address: "rebinding#test-body",
} satisfies Omit<CheckBinding, "edition">;

const OTHER_ENGINE_BINDING = {
  ...BRANCH_BINDING,
  ruleSet: "hone",
  engine: "eslint",
  checkOptions: { kind: "none" },
} satisfies Omit<LintCheckBinding, "edition">;

const BLOCK_RUN = {
  projection: "none",
  slices: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [
    {
      check: "branch-in-a-test#test-body",
      file: BLOCK,
      anchor: { line: 2, column: 1 },
      snippet: "if (a)",
      remedy: { form: "branching-with-if", fix: "Write a test for each case." },
    },
    {
      check: "branch-in-a-test#test-body",
      file: BLOCK,
      anchor: { line: 3, column: 1 },
      snippet: "a",
    },
  ],
  nativeExceptions: [],
  measured: [],
  inapplicable: [],
} satisfies NamedChecksRunReport;

describe("createFlaggedFormsPort", () => {
  it("runs the check's newest walker edition over the block and names the form of each hit that has a remedy", async () => {
    const ninthEdition = createEdition("9");
    assert(ninthEdition.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const eleventhEdition = createEdition("11");
    assert(eleventhEdition.outcome === "ok");
    const twelfthEdition = createEdition("12");
    assert(twelfthEdition.outcome === "ok");
    const newest: CheckBinding = { ...BRANCH_BINDING, edition: tenthEdition.value };
    const bindings: readonly CheckBinding[] = [
      newest,
      { ...BRANCH_BINDING, edition: ninthEdition.value },
      { ...OTHER_CHECK_BINDING, edition: eleventhEdition.value },
      { ...OTHER_ENGINE_BINDING, edition: twelfthEdition.value },
    ];
    const path = {
      join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/recipe-example.test.ts"),
    };
    const run = vi
      .fn<NamedChecksRunner["run"]>()
      .mockResolvedValue({ outcome: "ok", value: BLOCK_RUN });
    const createRunner = vi.fn<CreateBlockRunner>().mockReturnValue({ run });

    const named = await createFlaggedFormsPort({ createRunner, path, repoRoot: REPO }).read({
      source: "if (a) {}\n",
      check: "branch-in-a-test#test-body",
      bindings,
    });

    expect(named).toEqual({ outcome: "ok", value: ["branching-with-if"] });
    expect(path.join).toHaveBeenCalledExactlyOnceWith({
      segments: ["/repo", "recipe-example.test.ts"],
    });
    expect(createRunner).toHaveBeenCalledExactlyOnceWith({
      blockPath: "/repo/recipe-example.test.ts",
      text: 'import { assert, expect, it, vi } from "vitest";\nif (a) {}\n',
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      repoRoot: "/repo",
      installRoot: "/repo",
      files: ["recipe-example.test.ts"],
      trackedPaths: ["recipe-example.test.ts"],
      bindings: [newest],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    });
  });

  it("fails with the kind of the walker's failure", async () => {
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

    const named = await createFlaggedFormsPort({ createRunner, path, repoRoot: REPO }).read({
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
