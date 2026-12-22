import { assert, describe, expect, it, vi } from "vitest";

import type { NamedConformancePort } from "../../../application/ports/engine/engine-port.ts";
import type { RunnerCall } from "../../../application/ports/engine/runner-module.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import type { SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import { namedCheckConformance } from "./conformance.ts";

const CLASS_BINDING = {
  address: "authored-class-or-this#class-keyword",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: "/install/walker/authored-class-or-this/class-keyword",
  checkSettings: {},
  settings: { module: "class-syntax.ts" },
} satisfies Omit<CheckBinding, "edition">;

const CLASS_ON_LINES_1_AND_3 = {
  name: "two classes",
  source: "class A {}\nconst b = 1;\nclass C {}\n",
  expectedLines: [1, 3],
} satisfies Omit<SourceCase, "fileName">;

const NO_CLASS = {
  name: "no class",
  source: "const b = 1;\n",
  expectedLines: [],
} satisfies Omit<SourceCase, "fileName">;

const createCases = (paths: {
  readonly twoClasses: RepoPath;
  readonly noClass: RepoPath;
}): readonly SourceCase[] => [
  { ...CLASS_ON_LINES_1_AND_3, fileName: paths.twoClasses },
  { ...NO_CLASS, fileName: paths.noClass },
];

const conformingWith = (returned: unknown) => ({
  conform: vi.fn<RunnerCall>().mockResolvedValue(returned),
});

const createConformance = (
  request: Pick<Parameters<NamedConformancePort["conform"]>[0], "runner"> & {
    readonly edition: Edition;
    readonly twoClasses: RepoPath;
    readonly noClass: RepoPath;
  },
) =>
  namedCheckConformance({
    binding: { ...CLASS_BINDING, edition: request.edition },
    cases: createCases(request),
    runner: request.runner,
  });

describe("namedCheckConformance", () => {
  it("has no failures when every case's flagged lines equal its expected lines", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "two classes", flaggedLines: [1, 3] },
          { caseName: "no class", flaggedLines: [] },
        ],
      }),
    });

    expect(conformance).toEqual({ outcome: "ok", value: [] });
  });

  it("calls conform once with the check binding and cases and never calls run", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");
    const classBinding: CheckBinding = { ...CLASS_BINDING, edition: firstEdition.value };
    const runner = conformingWith({
      outcome: "ok",
      value: [
        { caseName: "two classes", flaggedLines: [1, 3] },
        { caseName: "no class", flaggedLines: [] },
      ],
    });
    const run = vi.fn();
    const cases = createCases({ twoClasses: twoClasses.value, noClass: noClass.value });
    const engine = { ...runner, run };

    const conformance = await createConformance({
      runner: engine,
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
    });

    expect({
      conformance,
      conformCalls: runner.conform.mock.calls,
      runCalls: run.mock.calls,
    }).toEqual({
      conformance: { outcome: "ok", value: [] },
      conformCalls: [[{ binding: classBinding, cases }]],
      runCalls: [],
    });
  });

  it("compares flagged lines as a set, ignoring their order", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "no class", flaggedLines: [] },
          { caseName: "two classes", flaggedLines: [3, 1] },
        ],
      }),
    });

    expect(conformance).toEqual({ outcome: "ok", value: [] });
  });

  it("compares flagged lines as a set, tolerating a line flagged twice", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "two classes", flaggedLines: [1, 3, 3] },
          { caseName: "no class", flaggedLines: [] },
        ],
      }),
    });

    expect(conformance).toEqual({ outcome: "ok", value: [] });
  });

  it("reports a case whose flagged lines miss an expected line", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "two classes", flaggedLines: [1] },
          { caseName: "no class", flaggedLines: [] },
        ],
      }),
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [
        {
          check: CLASS_BINDING.address,
          caseName: "two classes",
          expectedLines: [1, 3],
          flaggedLines: [1],
        },
      ],
    });
  });

  it("reports an allow case whose runner flagged a line", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "two classes", flaggedLines: [1, 3] },
          { caseName: "no class", flaggedLines: [1] },
        ],
      }),
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [
        {
          check: CLASS_BINDING.address,
          caseName: "no class",
          expectedLines: [],
          flaggedLines: [1],
        },
      ],
    });
  });

  it("reports a failing case's expected and flagged lines as sorted, de-duplicated sets", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const classBinding: CheckBinding = { ...CLASS_BINDING, edition: firstEdition.value };

    const conformance = await namedCheckConformance({
      binding: classBinding,
      cases: [{ ...CLASS_ON_LINES_1_AND_3, fileName: twoClasses.value, expectedLines: [3, 1, 3] }],
      runner: conformingWith({
        outcome: "ok",
        value: [{ caseName: "two classes", flaggedLines: [5, 1, 5, 2] }],
      }),
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [
        {
          check: CLASS_BINDING.address,
          caseName: "two classes",
          expectedLines: [1, 3],
          flaggedLines: [1, 2, 5],
        },
      ],
    });
  });

  it.each([
    {
      name: "leaves out the lines a generated-reading check flags",
      conventions: ["generated"],
      failures: [],
    },
    {
      name: "keeps the lines a check that reads no generated files flags",
      conventions: [],
      failures: [
        {
          check: "authored-class-or-this#class-keyword",
          caseName: "generated class",
          expectedLines: [],
          flaggedLines: [1],
        },
      ],
    },
  ] as const)("$name in an example declared generated", async ({ conventions, failures }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const generatedFile = createRepoPath("src/generated/schema.ts");
    assert(generatedFile.outcome === "ok");
    const binding = { ...CLASS_BINDING, conventions, edition: firstEdition.value };
    const generatedCase = {
      name: "generated class",
      fileName: generatedFile.value,
      source: "class Schema {}\n",
      expectedLines: [],
      generated: { outsideParty: "graphql-codegen" },
    };
    const runner = conformingWith({
      outcome: "ok",
      value: [{ caseName: "generated class", flaggedLines: [1] }],
    });

    const conformance = await namedCheckConformance({ binding, cases: [generatedCase], runner });

    expect(conformance).toEqual({ outcome: "ok", value: failures });
  });

  it("is runner-invalid-output when the verdicts miss a case", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [{ caseName: "two classes", flaggedLines: [1, 3] }],
      }),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: expect.stringContaining("case no class has no single verdict"),
        },
      ],
    });
  });

  it("is runner-invalid-output when two verdicts name the same case", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "two classes", flaggedLines: [1, 3] },
          { caseName: "no class", flaggedLines: [] },
          { caseName: "two classes", flaggedLines: [1, 3] },
        ],
      }),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: expect.stringContaining("case two classes has no single verdict"),
        },
      ],
    });
  });

  it("is runner-invalid-output when a verdict names an unknown case", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "two classes", flaggedLines: [1, 3] },
          { caseName: "no class", flaggedLines: [] },
          { caseName: "three classes", flaggedLines: [1] },
        ],
      }),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: expect.stringContaining("a verdict names the unknown case three classes"),
        },
      ],
    });
  });

  it("is runner-invalid-output when a verdict flags line 0", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "ok",
        value: [
          { caseName: "two classes", flaggedLines: [0, 1, 3] },
          { caseName: "no class", flaggedLines: [] },
        ],
      }),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: expect.stringContaining("→ at value[0].flaggedLines[0]"),
        },
      ],
    });
  });

  it("is runner-invalid-output when conform throws synchronously", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");
    const runner = {
      ...conformingWith({ outcome: "ok", value: [] }),
      conform: vi.fn<RunnerCall>().mockThrow(new Error("the runner threw")),
    };

    const conformance = await createConformance({
      runner,
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: expect.stringContaining("the runner call threw or rejected: the runner threw"),
        },
      ],
    });
  });

  it("is runner-invalid-output when conform rejects", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");
    const runner = {
      ...conformingWith({ outcome: "ok", value: [] }),
      conform: vi.fn<RunnerCall>().mockRejectedValue(new Error("the runner rejected")),
    };

    const conformance = await createConformance({
      runner,
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "runner-invalid-output",
          detail: expect.stringContaining("the runner call threw or rejected: the runner rejected"),
        },
      ],
    });
  });

  it("passes the runner's own failure through unchanged", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const twoClasses = createRepoPath("src/two-classes.ts");
    assert(twoClasses.outcome === "ok");
    const noClass = createRepoPath("src/no-class.ts");
    assert(noClass.outcome === "ok");

    const conformance = await createConformance({
      edition: firstEdition.value,
      twoClasses: twoClasses.value,
      noClass: noClass.value,
      runner: conformingWith({
        outcome: "failed",
        error: [
          {
            kind: "piece-invalid",
            pieceRoot: "/install/walker/authored-class-or-this/class-keyword",
            detail: "no check export",
          },
        ],
      }),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: "/install/walker/authored-class-or-this/class-keyword",
          detail: "no check export",
        },
      ],
    });
  });
});
