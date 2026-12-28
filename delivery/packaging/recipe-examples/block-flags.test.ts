import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../src/domain/repository/repo-path.ts";
import { createEdition } from "../../../src/domain/rule-set/create-edition.ts";
import type { CheckBinding, LintCheckBinding } from "../../../src/domain/runner/check-binding.ts";
import type { ConformingRunner } from "../../../src/infrastructure/engines/protocol/conformance.ts";
import { createBlockFlagsPort } from "./block-flags.ts";

const ANY = {
  address: "untyped-value#explicit-any",
  ruleSet: "hone",
  engine: "eslint",
  checkOptions: { kind: "piece" },
  settings: {},
  pieceRoot: "/repo/untyped-value/explicit-any",
  anchor: { kind: "file" },
  settingValues: {},
} satisfies Omit<LintCheckBinding, "edition">;

const BLOCK = {
  recipe: "assert-to-narrow",
  example: "an-any",
  position: 1,
  source: "expect(row).toBe(1);\n",
};

const CASE_NAME = "assert-to-narrow/an-any 1";

describe("createBlockFlagsPort", () => {
  it("holds each block to each binding on its own engine, inside a test for assertion sites, and lists the flagged lines", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const assertionSite: CheckBinding = {
      ...ANY,
      edition: firstEdition.value,
      address: "assertion-outside-a-test-body#assertion-site",
      engine: "walker",
    };
    const any: CheckBinding = { ...ANY, edition: firstEdition.value };
    const walker = {
      conform: vi.fn<ConformingRunner["conform"]>().mockResolvedValue({
        outcome: "ok",
        value: [{ check: assertionSite.address, caseName: CASE_NAME, flaggedLines: [] }],
      }),
    };
    const eslint = {
      conform: vi.fn<ConformingRunner["conform"]>().mockResolvedValue({
        outcome: "ok",
        value: [{ check: any.address, caseName: CASE_NAME, flaggedLines: [2] }],
      }),
    };

    const flags = await createBlockFlagsPort({
      runners: {
        walker,
        eslint,
        oxlint: { conform: vi.fn<ConformingRunner["conform"]>() },
        review: { conform: vi.fn<ConformingRunner["conform"]>() },
      },
      blockFile: blockFile.value,
    }).read({ blocks: [BLOCK], bindings: [assertionSite, any] });

    expect(flags).toEqual({
      outcome: "ok",
      value: [{ block: BLOCK, check: "untyped-value#explicit-any", lines: [2] }],
    });
    expect(walker.conform).toHaveBeenCalledExactlyOnceWith({
      bindings: [assertionSite],
      cases: [
        {
          name: CASE_NAME,
          fileName: "examples/block.test.ts",
          source:
            'import { assert, expect, it, vi } from "vitest";\nit("example", () => {\nexpect(row).toBe(1);\n\n});',
          expectedLines: [],
        },
      ],
    });
    expect(eslint.conform).toHaveBeenCalledExactlyOnceWith({
      bindings: [any],
      cases: [
        {
          name: CASE_NAME,
          fileName: "examples/block.test.ts",
          source: 'import { assert, expect, it, vi } from "vitest";\nexpect(row).toBe(1);\n',
          expectedLines: [],
        },
      ],
    });
  });

  it("holds the checks of one engine in one call, and a check's second edition in another", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const any: CheckBinding = { ...ANY, edition: firstEdition.value };
    const anyAgain: CheckBinding = { ...ANY, edition: secondEdition.value };
    const casts: CheckBinding = { ...any, address: "claimed-type#unlisted-cast-site" };
    const cases = [
      {
        name: CASE_NAME,
        fileName: "examples/block.test.ts",
        source: 'import { assert, expect, it, vi } from "vitest";\nexpect(row).toBe(1);\n',
        expectedLines: [],
      },
    ];
    const eslint = {
      conform: vi
        .fn<ConformingRunner["conform"]>()
        .mockResolvedValueOnce({
          outcome: "ok",
          value: [
            { check: any.address, caseName: CASE_NAME, flaggedLines: [] },
            { check: casts.address, caseName: CASE_NAME, flaggedLines: [] },
          ],
        })
        .mockResolvedValueOnce({
          outcome: "ok",
          value: [{ check: any.address, caseName: CASE_NAME, flaggedLines: [] }],
        }),
    };

    const flags = await createBlockFlagsPort({
      runners: {
        walker: { conform: vi.fn<ConformingRunner["conform"]>() },
        eslint,
        oxlint: { conform: vi.fn<ConformingRunner["conform"]>() },
        review: { conform: vi.fn<ConformingRunner["conform"]>() },
      },
      blockFile: blockFile.value,
    }).read({ blocks: [BLOCK], bindings: [any, casts, anyAgain] });

    expect(flags).toEqual({ outcome: "ok", value: [] });
    expect(eslint.conform.mock.calls).toEqual([
      [{ bindings: [any, casts], cases }],
      [{ bindings: [anyAgain], cases }],
    ]);
  });

  it("fails with the engine, the check and every failure of its runner", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const any: CheckBinding = { ...ANY, edition: firstEdition.value };
    const eslint = {
      conform: vi.fn<ConformingRunner["conform"]>().mockResolvedValue({
        outcome: "failed",
        error: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          {
            kind: "plugin-conflict",
            detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
          },
        ],
      }),
    };

    const flags = await createBlockFlagsPort({
      runners: {
        walker: { conform: vi.fn<ConformingRunner["conform"]>() },
        eslint,
        oxlint: { conform: vi.fn<ConformingRunner["conform"]>() },
        review: { conform: vi.fn<ConformingRunner["conform"]>() },
      },
      blockFile: blockFile.value,
    }).read({ blocks: [BLOCK], bindings: [any] });

    expect(flags).toEqual({
      outcome: "failed",
      error: {
        kind: "conformance-failed",
        engine: "eslint",
        failures: [
          {
            checks: ["untyped-value#explicit-any"],
            failures: [
              { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
              {
                kind: "plugin-conflict",
                detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
              },
            ],
          },
        ],
      },
    });
    expect(eslint.conform).toHaveBeenCalledOnce();
  });

  it("fails with the engine and the check whose runner rejects", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const any: CheckBinding = { ...ANY, edition: firstEdition.value };
    const eslint = {
      conform: vi.fn<ConformingRunner["conform"]>().mockRejectedValue(new Error("broken")),
    };

    const flags = await createBlockFlagsPort({
      runners: {
        walker: { conform: vi.fn<ConformingRunner["conform"]>() },
        eslint,
        oxlint: { conform: vi.fn<ConformingRunner["conform"]>() },
        review: { conform: vi.fn<ConformingRunner["conform"]>() },
      },
      blockFile: blockFile.value,
    }).read({ blocks: [BLOCK], bindings: [any] });

    expect(flags).toEqual({
      outcome: "failed",
      error: {
        kind: "conformance-failed",
        engine: "eslint",
        failures: [
          {
            checks: ["untyped-value#explicit-any"],
            failures: [
              { kind: "runner-invalid-output", detail: { kind: "call-threw", detail: "broken" } },
            ],
          },
        ],
      },
    });
  });

  it("fails with only the check whose runner fails when it shares a call with another", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const any: CheckBinding = { ...ANY, edition: firstEdition.value };
    const casts: CheckBinding = { ...any, address: "claimed-type#unlisted-cast-site" };
    const toolFailed = {
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } }],
    };
    const eslint = {
      conform: vi
        .fn<ConformingRunner["conform"]>()
        .mockResolvedValueOnce(toolFailed)
        .mockResolvedValueOnce({
          outcome: "ok",
          value: [{ check: any.address, caseName: CASE_NAME, flaggedLines: [] }],
        })
        .mockResolvedValueOnce(toolFailed),
    };

    const flags = await createBlockFlagsPort({
      runners: {
        walker: { conform: vi.fn<ConformingRunner["conform"]>() },
        eslint,
        oxlint: { conform: vi.fn<ConformingRunner["conform"]>() },
        review: { conform: vi.fn<ConformingRunner["conform"]>() },
      },
      blockFile: blockFile.value,
    }).read({ blocks: [BLOCK], bindings: [any, casts] });

    expect(flags).toEqual({
      outcome: "failed",
      error: {
        kind: "conformance-failed",
        engine: "eslint",
        failures: [
          {
            checks: ["claimed-type#unlisted-cast-site"],
            failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } }],
          },
        ],
      },
    });
  });

  it("fails with every check of a call that fails only when they run together", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const blockFile = createRepoPath("examples/block.test.ts");
    assert(blockFile.outcome === "ok");
    const any: CheckBinding = { ...ANY, edition: firstEdition.value };
    const casts: CheckBinding = { ...any, address: "claimed-type#unlisted-cast-site" };
    const eslint = {
      conform: vi
        .fn<ConformingRunner["conform"]>()
        .mockResolvedValueOnce({
          outcome: "failed",
          error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } }],
        })
        .mockResolvedValueOnce({
          outcome: "ok",
          value: [{ check: any.address, caseName: CASE_NAME, flaggedLines: [] }],
        })
        .mockResolvedValueOnce({
          outcome: "ok",
          value: [{ check: casts.address, caseName: CASE_NAME, flaggedLines: [] }],
        }),
    };

    const flags = await createBlockFlagsPort({
      runners: {
        walker: { conform: vi.fn<ConformingRunner["conform"]>() },
        eslint,
        oxlint: { conform: vi.fn<ConformingRunner["conform"]>() },
        review: { conform: vi.fn<ConformingRunner["conform"]>() },
      },
      blockFile: blockFile.value,
    }).read({ blocks: [BLOCK], bindings: [any, casts] });

    expect(flags).toEqual({
      outcome: "failed",
      error: {
        kind: "conformance-failed",
        engine: "eslint",
        failures: [
          {
            checks: ["untyped-value#explicit-any", "claimed-type#unlisted-cast-site"],
            failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } }],
          },
        ],
      },
    });
  });
});
