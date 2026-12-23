import { assert, describe, expect, it, vi } from "vitest";

import { TOOL_RULE_SET } from "../../../src/domain/rule-set/clause-address.ts";
import { createEdition } from "../../../src/domain/rule-set/create-edition.ts";
import type { Edition } from "../../../src/domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../src/domain/runner/check-binding.ts";
import type { BlockFlagsPort, FlaggedFormsPort, TypeErrorsPort } from "./block-verdicts-port.ts";
import type { ExamplePage } from "./example-pages.ts";
import { type ExampleRefusal, findExampleRefusals } from "./example-refusals.ts";
import type { ListedPiece } from "./listed-piece.ts";

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  forms: ["a-let"],
};

const createLetPiece = (edition: Edition): ListedPiece => ({
  engine: "walker",
  check: "rebinding#test-body",
  editions: [edition],
});

const LET_BINDING = {
  address: "rebinding#test-body",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  settings: {},
  pieceRoot: "/repo/rebinding/test-body",
  anchor: { kind: "file" },
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;

const STUB_PAGE: ExamplePage = {
  kind: "read",
  recipe: "stub-with-vi-fn",
  example: "a-let",
  answers: [{ check: REBINDING_TEST_BODY, form: "a-let" }],
  before: "let a = 1;\n",
  after: ["const a = 1;\n", "const [a] = [1];\n"],
};

type StructureRow = {
  readonly name: string;
  readonly pages: readonly ExamplePage[];
  readonly refusals: readonly ExampleRefusal[];
};

describe("findExampleRefusals", () => {
  it("refuses nothing where each form has an example whose before block is flagged with it and whose after blocks pass, and asks about each block", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const letPiece = createLetPiece(firstEdition.value);
    const letBinding: CheckBinding = { ...LET_BINDING, edition: firstEdition.value };
    const typeErrors = { read: vi.fn<TypeErrorsPort["read"]>().mockReturnValue([]) };
    const flags = {
      read: vi.fn<BlockFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
    };
    const flaggedForms = {
      read: vi
        .fn<FlaggedFormsPort["read"]>()
        .mockResolvedValue({ outcome: "ok", value: ["a-let"] }),
    };
    const blocks = [
      { recipe: "stub-with-vi-fn", example: "a-let", position: 1, source: "const a = 1;\n" },
      { recipe: "stub-with-vi-fn", example: "a-let", position: 2, source: "const [a] = [1];\n" },
    ];

    const refusals = await findExampleRefusals({
      checks: [REBINDING_TEST_BODY],
      pieces: [letPiece],
      bindings: [letBinding],
      pages: [STUB_PAGE],
      typeErrors,
      flags,
      flaggedForms,
    });

    expect(refusals).toEqual([]);
    expect(typeErrors.read).toHaveBeenCalledExactlyOnceWith({ blocks });
    expect(flags.read).toHaveBeenCalledExactlyOnceWith({ blocks, bindings: [letBinding] });
    expect(flaggedForms.read).toHaveBeenCalledExactlyOnceWith({
      source: "let a = 1;\n",
      check: "rebinding#test-body",
      bindings: [letBinding],
    });
  });

  it.each<StructureRow>([
    {
      name: "a page it could not read, and the form left without an example",
      pages: [
        {
          kind: "unreadable",
          recipe: "stub-with-vi-fn",
          example: "a-let",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      ],
      refusals: [
        {
          kind: "page-unreadable",
          recipe: "stub-with-vi-fn",
          example: "a-let",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
        { kind: "form-without-an-example", check: "rebinding#test-body", form: "a-let" },
      ],
    },
    {
      name: "an example answering a form its check does not declare",
      pages: [
        STUB_PAGE,
        {
          kind: "read",
          recipe: "assert-to-narrow",
          example: "a-var",
          answers: [{ check: REBINDING_TEST_BODY, form: "a-var" }],
          before: "var a = 1;\n",
          after: ["const a = 1;\n"],
        },
      ],
      refusals: [
        {
          kind: "example-answers-no-form",
          recipe: "assert-to-narrow",
          example: "a-var",
          check: "rebinding#test-body",
          form: "a-var",
        },
        {
          kind: "flagged-form-not-named",
          recipe: "assert-to-narrow",
          example: "a-var",
          check: "rebinding#test-body",
          form: "a-var",
          named: ["a-let"],
        },
      ],
    },
    {
      name: "an example with no block",
      pages: [
        {
          kind: "read",
          recipe: "stub-with-vi-fn",
          example: "a-let",
          answers: [{ check: REBINDING_TEST_BODY, form: "a-let" }],
          before: undefined,
          after: [],
        },
      ],
      refusals: [
        { kind: "example-without-before-block", recipe: "stub-with-vi-fn", example: "a-let" },
      ],
    },
    {
      name: "an example with nothing after its before block",
      pages: [
        {
          kind: "read",
          recipe: "stub-with-vi-fn",
          example: "a-let",
          answers: [{ check: REBINDING_TEST_BODY, form: "a-let" }],
          before: "let a = 1;\n",
          after: [],
        },
      ],
      refusals: [
        { kind: "example-without-after-block", recipe: "stub-with-vi-fn", example: "a-let" },
      ],
    },
  ])("refuses $name", async ({ pages, refusals }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const letPiece = createLetPiece(firstEdition.value);
    const letBinding: CheckBinding = { ...LET_BINDING, edition: firstEdition.value };

    const found = await findExampleRefusals({
      checks: [REBINDING_TEST_BODY],
      pieces: [letPiece],
      bindings: [letBinding],
      pages,
      typeErrors: { read: vi.fn<TypeErrorsPort["read"]>().mockReturnValue([]) },
      flags: {
        read: vi.fn<BlockFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
      flaggedForms: {
        read: vi
          .fn<FlaggedFormsPort["read"]>()
          .mockResolvedValue({ outcome: "ok", value: ["a-let"] }),
      },
    });

    expect(found).toEqual(refusals);
  });

  it("refuses an after block that does not compile or that a check flags, a diagnostic outside the blocks, and a before block flagged with another form", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const letPiece = createLetPiece(firstEdition.value);
    const letBinding: CheckBinding = { ...LET_BINDING, edition: firstEdition.value };
    const block = {
      recipe: "stub-with-vi-fn",
      example: "a-let",
      position: 2,
      source: "const [a] = [1];\n",
    };

    const refusals = await findExampleRefusals({
      checks: [REBINDING_TEST_BODY],
      pieces: [letPiece],
      bindings: [letBinding],
      pages: [STUB_PAGE],
      typeErrors: {
        read: vi.fn<TypeErrorsPort["read"]>().mockReturnValue([
          { kind: "in-a-block", block, message: "Object is possibly 'undefined'." },
          { kind: "outside-the-blocks", message: "option 'strict' is invalid" },
        ]),
      },
      flags: {
        read: vi.fn<BlockFlagsPort["read"]>().mockResolvedValue({
          outcome: "ok",
          value: [{ block, check: "loop-keyword#loop-statement", lines: [2] }],
        }),
      },
      flaggedForms: {
        read: vi
          .fn<FlaggedFormsPort["read"]>()
          .mockResolvedValue({ outcome: "ok", value: ["a-ternary"] }),
      },
    });

    expect(refusals).toEqual([
      {
        kind: "after-block-does-not-compile",
        recipe: "stub-with-vi-fn",
        example: "a-let",
        position: 2,
        message: "Object is possibly 'undefined'.",
      },
      { kind: "diagnostic-outside-the-blocks", message: "option 'strict' is invalid" },
      {
        kind: "after-block-flagged",
        recipe: "stub-with-vi-fn",
        example: "a-let",
        position: 2,
        check: "loop-keyword#loop-statement",
        lines: [2],
      },
      {
        kind: "flagged-form-not-named",
        recipe: "stub-with-vi-fn",
        example: "a-let",
        check: "rebinding#test-body",
        form: "a-let",
        named: ["a-ternary"],
      },
    ]);
  });

  it("refuses a listed piece that the bindings it runs the blocks over leave out", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const letPiece = createLetPiece(firstEdition.value);

    const refusals = await findExampleRefusals({
      checks: [REBINDING_TEST_BODY],
      pieces: [letPiece],
      bindings: [],
      pages: [STUB_PAGE],
      typeErrors: { read: vi.fn<TypeErrorsPort["read"]>().mockReturnValue([]) },
      flags: {
        read: vi.fn<BlockFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
      flaggedForms: {
        read: vi
          .fn<FlaggedFormsPort["read"]>()
          .mockResolvedValue({ outcome: "ok", value: ["a-let"] }),
      },
    });

    expect(refusals).toEqual([
      {
        kind: "piece-not-run",
        engine: "walker",
        check: "rebinding#test-body",
        edition: firstEdition.value,
      },
    ]);
  });

  it("refuses with each engine's failure when the checks cannot run", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const letPiece = createLetPiece(firstEdition.value);
    const letBinding: CheckBinding = { ...LET_BINDING, edition: firstEdition.value };

    const refusals = await findExampleRefusals({
      checks: [REBINDING_TEST_BODY],
      pieces: [letPiece],
      bindings: [letBinding],
      pages: [STUB_PAGE],
      typeErrors: { read: vi.fn<TypeErrorsPort["read"]>().mockReturnValue([]) },
      flags: {
        read: vi.fn<BlockFlagsPort["read"]>().mockResolvedValue({
          outcome: "failed",
          error: {
            kind: "conformance-failed",
            engine: "eslint",
            failures: [
              {
                checks: ["rebinding#test-body"],
                failures: [
                  { kind: "tool-failed", detail: { kind: "unconverted", text: "eslint" } },
                ],
              },
            ],
          },
        }),
      },
      flaggedForms: {
        read: vi.fn<FlaggedFormsPort["read"]>().mockResolvedValue({
          outcome: "failed",
          error: {
            kind: "walker-run-failed",
            failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "walker" } }],
          },
        }),
      },
    });

    expect(refusals).toEqual([
      {
        kind: "verdicts-failed",
        failure: {
          kind: "conformance-failed",
          engine: "eslint",
          failures: [
            {
              checks: ["rebinding#test-body"],
              failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "eslint" } }],
            },
          ],
        },
      },
      {
        kind: "verdicts-failed",
        failure: {
          kind: "walker-run-failed",
          failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "walker" } }],
        },
      },
    ]);
  });
});
