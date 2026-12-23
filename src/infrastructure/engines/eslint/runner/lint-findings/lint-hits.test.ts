import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { lineSnippet, namedHitsCutFrom, namedMessageReadingOf } from "./lint-hits.ts";

const FILE = "src/a.ts";

const createClassSyntax = (request: {
  readonly classSyntaxAddress: ClauseAddress;
}): { readonly ruleId: string; readonly clause: { readonly address: ClauseAddress } } => ({
  ruleId: "hone/no-class-authoring",
  clause: { address: request.classSyntaxAddress },
});

describe("lineSnippet", () => {
  it("trims a line within the snippet limit", () => {
    const snippet = lineSnippet({ line: "    class Widget {}  ", column: 5 });

    expect(snippet).toBe("class Widget {}");
  });

  it("cuts a line past the snippet limit at the column, behind the cut mark", () => {
    const snippet = lineSnippet({
      line: "  var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;class Flagged {}",
      column: 203,
    });

    expect(snippet).toBe("…class Flagged {}");
  });
});

describe("namedMessageReadingOf", () => {
  it("keeps each selected rule’s named identity and leaves an unrelated rule out", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const namedMessageReading = namedMessageReadingOf({
      file: filePath.value,
      messages: [
        { ruleId: classSyntax.ruleId, line: 2, column: 5, message: "class found" },
        { ruleId: "no-console", line: 3, column: 1, message: "console found" },
      ],
      selected: [{ ruleId: classSyntax.ruleId, check: "authored-class-or-this#class-keyword" }],
    });

    expect(namedMessageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [
          {
            check: "authored-class-or-this#class-keyword",
            line: 2,
            column: 5,
            reach: { kind: "point" },
          },
        ],
        nativeExceptions: [],
      },
    });
  });

  it("carries the specifics a selected rule reports onto its hits", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const namedMessageReading = namedMessageReadingOf({
      file: filePath.value,
      messages: [{ ruleId: "hone-cd6/naming-convention", line: 1, column: 5, message: "name" }],
      selected: [
        {
          ruleId: "hone-cd6/naming-convention",
          check: "name-off-its-casing#naming-convention",
          reported: ["flagged-name"],
        },
      ],
    });

    expect(namedMessageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [
          {
            check: "name-off-its-casing#naming-convention",
            reported: ["flagged-name"],
            line: 1,
            column: 5,
            reach: { kind: "point" },
          },
        ],
        nativeExceptions: [],
      },
    });
  });

  it("gives a hit the reach of a message that names where it ends", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const namedMessageReading = namedMessageReadingOf({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone/naming",
          line: 1,
          column: 5,
          endLine: 1,
          endColumn: 15,
          message: "misnamed",
        },
      ],
      selected: [{ ruleId: "hone/naming", check: "name-off-its-casing#naming-convention" }],
    });

    expect(namedMessageReading).toStrictEqual({
      outcome: "ok",
      value: {
        ruleHits: [
          {
            check: "name-off-its-casing#naming-convention",
            line: 1,
            column: 5,
            reach: { kind: "spanned", endLine: 1, endColumn: 15 },
          },
        ],
        nativeExceptions: [],
      },
    });
  });

  it("fails as tool-failed, naming the file, on an inline-config message it does not know", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const namedMessageReading = namedMessageReadingOf({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone-core/inline-config",
          messageId: "inline-config-unreadable",
          line: 4,
          column: 1,
          message: "the inline config could not be read",
        },
      ],
      selected: [
        { ruleId: "hone/no-class-authoring", check: "authored-class-or-this#class-keyword" },
      ],
    });

    expect(namedMessageReading).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: "src/a.ts: the inline config could not be read" },
      },
    });
  });
});

const INLINE_CONFIG = "hone-core/inline-config";

const OPEN_DISABLE = {
  ruleId: INLINE_CONFIG,
  messageId: "inline-disable",
  line: 2,
  column: 1,
  message: "/* eslint-disable */",
};

const BARE_ENABLE = {
  ruleId: INLINE_CONFIG,
  messageId: "inline-enable",
  line: 9,
  column: 1,
  message: "/* eslint-enable */",
};

describe("namedMessageReadingOf, how far an inline disable reaches", () => {
  it.each([
    {
      form: "a next-line disable",
      messages: [
        { ...OPEN_DISABLE, message: "// eslint-disable-next-line hone/no-class-authoring" },
      ],
      text: "// eslint-disable-next-line hone/no-class-authoring",
      reach: "one-check",
      extent: "lines",
    },
    {
      form: "an unclosed disable",
      messages: [OPEN_DISABLE],
      text: "/* eslint-disable */",
      reach: "every-selected-check",
      extent: "to-end-of-file",
    },
    {
      form: "a disable closed by a bare enable",
      messages: [OPEN_DISABLE, BARE_ENABLE],
      text: "/* eslint-disable */",
      reach: "every-selected-check",
      extent: "lines",
    },
    {
      form: "a disable closed by an enable naming its rule",
      messages: [
        OPEN_DISABLE,
        { ...BARE_ENABLE, message: "/* eslint-enable hone/no-class-authoring */" },
      ],
      text: "/* eslint-disable */",
      reach: "every-selected-check",
      extent: "lines",
    },
    {
      form: "a disable an enable names another rule for",
      messages: [OPEN_DISABLE, { ...BARE_ENABLE, message: "/* eslint-enable no-console */" }],
      text: "/* eslint-disable */",
      reach: "every-selected-check",
      extent: "to-end-of-file",
    },
    {
      form: "a disable after a bare enable",
      messages: [{ ...BARE_ENABLE, line: 1 }, OPEN_DISABLE],
      text: "/* eslint-disable */",
      reach: "every-selected-check",
      extent: "to-end-of-file",
    },
  ])("reads $form as reaching $extent", ({ messages, text, reach, extent }) => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const namedMessageReading = namedMessageReadingOf({
      file: filePath.value,
      messages,
      selected: [{ ruleId: classSyntax.ruleId, check: "authored-class-or-this#class-keyword" }],
    });

    expect(namedMessageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            check: "authored-class-or-this#class-keyword",
            file: filePath.value,
            line: 2,
            text,
            reach,
            extent,
          },
        ],
      },
    });
  });
});

describe("namedHitsCutFrom", () => {
  it("attaches the source line and zero-based column to the named hit", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const hits = namedHitsCutFrom({
      file: filePath.value,
      ruleHits: [
        {
          check: "authored-class-or-this#class-keyword",
          line: 2,
          column: 3,
          reach: { kind: "point" },
          reported: [],
        },
      ],
      lines: ["", "  class Example {}"],
    });

    expect(hits).toEqual([
      {
        check: "authored-class-or-this#class-keyword",
        file: filePath.value,
        anchor: { line: 2, column: 2 },
        snippet: "class Example {}",
      },
    ]);
  });

  it.each([
    {
      span: "of a typed declaration on one line",
      lines: ["let item_count: number = 0;"],
      endLine: 1,
      endColumn: 23,
      name: "item_count",
      snippet: "let item_count: number = 0;",
    },
    {
      span: "whose type runs onto the next line",
      lines: ["let item_count:", "  number = 0;"],
      endLine: 2,
      endColumn: 9,
      name: "item_count",
      snippet: "let item_count:",
    },
  ] as const)(
    "names the declared name at the start of a span $span as the flagged name",
    ({ lines, endLine, endColumn, name, snippet }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");

      const hits = namedHitsCutFrom({
        file: filePath.value,
        ruleHits: [
          {
            check: "name-off-its-casing#naming-convention",
            line: 1,
            column: 5,
            reach: { kind: "spanned", endLine, endColumn },
            reported: ["flagged-name"],
          },
        ],
        lines,
      });

      expect(hits).toStrictEqual([
        {
          check: "name-off-its-casing#naming-convention",
          file: filePath.value,
          anchor: { line: 1, column: 4 },
          snippet,
          specifics: { "flagged-name": name },
        },
      ]);
    },
  );

  it.each([
    { hit: "a point hit", reach: { kind: "point" }, reported: ["flagged-name"] },
    {
      hit: "a spanned hit of a check that reports nothing",
      reach: { kind: "spanned", endLine: 1, endColumn: 15 },
      reported: [],
    },
  ] as const)("adds no specifics to $hit", ({ reach, reported }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const hits = namedHitsCutFrom({
      file: filePath.value,
      ruleHits: [
        { check: "name-off-its-casing#naming-convention", line: 1, column: 5, reach, reported },
      ],
      lines: ["let item_count = 0;"],
    });

    expect(hits).toStrictEqual([
      {
        check: "name-off-its-casing#naming-convention",
        file: filePath.value,
        anchor: { line: 1, column: 4 },
        snippet: "let item_count = 0;",
      },
    ]);
  });
});
