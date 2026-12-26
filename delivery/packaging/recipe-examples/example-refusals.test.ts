import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../src/domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../src/domain/rule-set/clause-address.ts";
import { createEdition } from "../../../src/domain/rule-set/create-edition.ts";
import type { Edition } from "../../../src/domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../src/domain/runner/check-binding.ts";
import type {
  BlockFlagsPort,
  ConfigFlagsPort,
  FlaggedFormsPort,
  TypeErrorsPort,
} from "./block-verdicts-port.ts";
import type { ExamplePage } from "./example-pages.ts";
import { type ExampleRefusal, findExampleRefusals } from "./example-refusals.ts";
import type { ListedPiece } from "./listed-piece.ts";

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  forms: [{ name: "a-let", fix: "Keep the expected values fixed." }],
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
  before: { kind: "typescript", source: "let a = 1;\n" },
  after: [
    { kind: "typescript", source: "const a = 1;\n" },
    { kind: "typescript", source: "const [a] = [1];\n" },
  ],
  misnamedFiles: [],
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
    const configFlags = {
      read: vi.fn<ConfigFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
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
      configFlags,
      flaggedForms,
    });

    expect(refusals).toEqual([]);
    expect(typeErrors.read).toHaveBeenCalledExactlyOnceWith({ blocks });
    expect(flags.read).toHaveBeenCalledExactlyOnceWith({ blocks, bindings: [letBinding] });
    expect(configFlags.read).toHaveBeenCalledExactlyOnceWith({
      blocks: [],
      bindings: [letBinding],
    });
    expect(flaggedForms.read).toHaveBeenCalledExactlyOnceWith({
      block: { kind: "typescript", source: "let a = 1;\n" },
      check: "rebinding#test-body",
      bindings: [letBinding],
    });
  });

  it.each<StructureRow>([
    {
      name: "a page it could not read, and the form left without an example",
      pages: [
        { kind: "unreadable", recipe: "stub-with-vi-fn", example: "a-let", detail: "EACCES" },
      ],
      refusals: [
        { kind: "page-unreadable", recipe: "stub-with-vi-fn", example: "a-let", detail: "EACCES" },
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
          before: { kind: "typescript", source: "var a = 1;\n" },
          after: [{ kind: "typescript", source: "const a = 1;\n" }],
          misnamedFiles: [],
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
          misnamedFiles: [],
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
          before: { kind: "typescript", source: "let a = 1;\n" },
          after: [],
          misnamedFiles: [],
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
      configFlags: {
        read: vi.fn<ConfigFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
      flaggedForms: {
        read: vi
          .fn<FlaggedFormsPort["read"]>()
          .mockResolvedValue({ outcome: "ok", value: ["a-let"] }),
      },
    });

    expect(found).toEqual(refusals);
  });

  it("sends a config before block to the flagged forms and each config after block to the config flags, and none to the compiler", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const letBinding: CheckBinding = { ...LET_BINDING, edition: firstEdition.value };
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const before = { kind: "configs", files: [{ file: config.value, text: "{ }\n" }] } as const;
    const after = { kind: "configs", files: [{ file: config.value, text: "{}\n" }] } as const;
    const typeErrors = { read: vi.fn<TypeErrorsPort["read"]>().mockReturnValue([]) };
    const configFlags = {
      read: vi.fn<ConfigFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
    };
    const flaggedForms = {
      read: vi
        .fn<FlaggedFormsPort["read"]>()
        .mockResolvedValue({ outcome: "ok", value: ["a-let"] }),
    };

    const refusals = await findExampleRefusals({
      checks: [REBINDING_TEST_BODY],
      pieces: [createLetPiece(firstEdition.value)],
      bindings: [letBinding],
      pages: [{ ...STUB_PAGE, before, after: [after] }],
      typeErrors,
      flags: {
        read: vi.fn<BlockFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
      configFlags,
      flaggedForms,
    });

    expect(refusals).toEqual([]);
    expect(typeErrors.read).toHaveBeenCalledExactlyOnceWith({ blocks: [] });
    expect(configFlags.read).toHaveBeenCalledExactlyOnceWith({
      blocks: [{ recipe: "stub-with-vi-fn", example: "a-let", position: 1, files: after.files }],
      bindings: [letBinding],
    });
    expect(flaggedForms.read).toHaveBeenCalledExactlyOnceWith({
      block: before,
      check: "rebinding#test-body",
      bindings: [letBinding],
    });
  });

  it("refuses a block file whose name is not a repository path, and a config after block a check flags", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const files = [
      { file: config.value, text: '{ "compilerOptions": { "strict": false } }\n' },
    ] as const;
    const block = { recipe: "stub-with-vi-fn", example: "a-let", position: 1, files };

    const refusals = await findExampleRefusals({
      checks: [REBINDING_TEST_BODY],
      pieces: [createLetPiece(firstEdition.value)],
      bindings: [{ ...LET_BINDING, edition: firstEdition.value }],
      pages: [
        {
          ...STUB_PAGE,
          after: [{ kind: "configs", files }],
          misnamedFiles: ["../tsconfig.json"],
        },
      ],
      typeErrors: { read: vi.fn<TypeErrorsPort["read"]>().mockReturnValue([]) },
      flags: {
        read: vi.fn<BlockFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
      configFlags: {
        read: vi.fn<ConfigFlagsPort["read"]>().mockResolvedValue({
          outcome: "ok",
          value: [{ block, check: "strictness-weakened#strict", lines: [1] }],
        }),
      },
      flaggedForms: {
        read: vi
          .fn<FlaggedFormsPort["read"]>()
          .mockResolvedValue({ outcome: "ok", value: ["a-let"] }),
      },
    });

    expect(refusals).toEqual([
      {
        kind: "block-file-misnamed",
        recipe: "stub-with-vi-fn",
        example: "a-let",
        file: "../tsconfig.json",
      },
      {
        kind: "after-block-flagged",
        recipe: "stub-with-vi-fn",
        example: "a-let",
        position: 1,
        check: "strictness-weakened#strict",
        lines: [1],
      },
    ]);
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
      configFlags: {
        read: vi.fn<ConfigFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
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
      configFlags: {
        read: vi.fn<ConfigFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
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
      configFlags: {
        read: vi.fn<ConfigFlagsPort["read"]>().mockResolvedValue({ outcome: "ok", value: [] }),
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
