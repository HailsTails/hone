import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import {
  hitsCutFrom,
  type LintedClause,
  lineSnippet,
  mapMessagesToReading,
  namedHitsCutFrom,
  namedMessageReadingOf,
} from "./lint-hits.ts";

const FILE = "src/a.ts";

const FORTY_BUNDLED = "var a=1;var b=2;var c=3;var d=4;var e=5;";

const LIMIT_LONG_LINE = `${FORTY_BUNDLED}${FORTY_BUNDLED}${FORTY_BUNDLED}${FORTY_BUNDLED}${FORTY_BUNDLED}`;

const createClassSyntax = (request: {
  readonly classSyntaxAddress: ClauseAddress;
}): LintedClause => ({
  ruleId: "hone/no-class-authoring",
  clause: { address: request.classSyntaxAddress },
});

const createAbstractSyntax = (request: {
  readonly abstractSyntaxAddress: ClauseAddress;
}): LintedClause => ({
  ruleId: "hone/no-abstract-authoring",
  clause: { address: request.abstractSyntaxAddress },
});

const createSameRuleOnAbstractSyntax = (request: {
  readonly abstractSyntaxAddress: ClauseAddress;
}): LintedClause => ({
  ruleId: "hone/no-class-authoring",
  clause: { address: request.abstractSyntaxAddress },
});

describe("mapMessagesToReading", () => {
  it("reads a selected rule's message as a rule hit at its line and column", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const abstractSyntaxAddress = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const abstractSyntax = createAbstractSyntax({
      abstractSyntaxAddress: abstractSyntaxAddress.value,
    });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone/no-class-authoring",
          line: 3,
          column: 5,
          message: "classes are not authored",
        },
      ],
      selected: [classSyntax, abstractSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [{ clause: classSyntaxAddress.value, line: 3, column: 5 }],
        nativeExceptions: [],
      },
    });
  });

  it("reads nothing from a rule no clause selects", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [{ ruleId: "no-unused-vars", line: 1, column: 1, message: "unused" }],
      selected: [classSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "ok",
      value: { ruleHits: [], nativeExceptions: [] },
    });
  });

  it("reads a rule that two clauses select as a hit for the first of them", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const abstractSyntaxAddress = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const sameRuleOnAbstractSyntax = createSameRuleOnAbstractSyntax({
      abstractSyntaxAddress: abstractSyntaxAddress.value,
    });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone/no-class-authoring",
          line: 2,
          column: 1,
          message: "classes are not authored",
        },
      ],
      selected: [classSyntax, sameRuleOnAbstractSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [{ clause: classSyntaxAddress.value, line: 2, column: 1 }],
        nativeExceptions: [],
      },
    });
  });

  it("reads an inline disable naming a rule as a native exception on that rule's clause", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const abstractSyntaxAddress = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const abstractSyntax = createAbstractSyntax({
      abstractSyntaxAddress: abstractSyntaxAddress.value,
    });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone-core/inline-config",
          messageId: "inline-disable",
          line: 4,
          column: 1,
          message: "// eslint-disable-next-line hone/no-class-authoring",
        },
      ],
      selected: [classSyntax, abstractSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: classSyntaxAddress.value,
            file: filePath.value,
            line: 4,
            text: "// eslint-disable-next-line hone/no-class-authoring",
            reach: "one-clause",
          },
        ],
      },
    });
  });

  it("reads an inline disable naming no rule as a native exception on every selected clause", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const abstractSyntaxAddress = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const abstractSyntax = createAbstractSyntax({
      abstractSyntaxAddress: abstractSyntaxAddress.value,
    });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone-core/inline-config",
          messageId: "inline-disable",
          line: 1,
          column: 1,
          message: "/* eslint-disable */",
        },
      ],
      selected: [classSyntax, abstractSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: classSyntaxAddress.value,
            file: filePath.value,
            line: 1,
            text: "/* eslint-disable */",
            reach: "every-selected-clause",
          },
          {
            kind: "inline-disable",
            clause: abstractSyntaxAddress.value,
            file: filePath.value,
            line: 1,
            text: "/* eslint-disable */",
            reach: "every-selected-clause",
          },
        ],
      },
    });
  });

  it("reads an inline rule configuration as a native exception on the configured rule's clause", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const abstractSyntaxAddress = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const abstractSyntax = createAbstractSyntax({
      abstractSyntaxAddress: abstractSyntaxAddress.value,
    });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone-core/inline-config",
          messageId: "inline-rule-config",
          line: 1,
          column: 1,
          message: '/* eslint hone/no-class-authoring: "off" */',
        },
      ],
      selected: [classSyntax, abstractSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [],
        nativeExceptions: [
          {
            kind: "inline-rule-config",
            clause: classSyntaxAddress.value,
            file: filePath.value,
            line: 1,
            text: '/* eslint hone/no-class-authoring: "off" */',
          },
        ],
      },
    });
  });

  it("fails as tool-failed on an inline-config message it cannot read, naming the file", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [
        {
          ruleId: "hone-core/inline-config",
          messageId: "inline-config-unreadable",
          line: 1,
          column: 1,
          message: "inline configuration comments could not be read",
        },
      ],
      selected: [classSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: "src/a.ts: inline configuration comments could not be read",
      },
    });
  });

  it("gathers rule hits and native exceptions across a file's messages in message order", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const abstractSyntaxAddress = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const abstractSyntax = createAbstractSyntax({
      abstractSyntaxAddress: abstractSyntaxAddress.value,
    });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const messageReading = mapMessagesToReading({
      file: filePath.value,
      messages: [
        { ruleId: "hone/no-abstract-authoring", line: 1, column: 1, message: "abstract" },
        {
          ruleId: "hone-core/inline-config",
          messageId: "inline-disable",
          line: 2,
          column: 1,
          message: "// eslint-disable-next-line hone/no-class-authoring",
        },
        { ruleId: "hone/no-class-authoring", line: 5, column: 3, message: "class" },
      ],
      selected: [classSyntax, abstractSyntax],
    });

    expect(messageReading).toEqual({
      outcome: "ok",
      value: {
        ruleHits: [
          { clause: abstractSyntaxAddress.value, line: 1, column: 1 },
          { clause: classSyntaxAddress.value, line: 5, column: 3 },
        ],
        nativeExceptions: [
          {
            kind: "inline-disable",
            clause: classSyntaxAddress.value,
            file: filePath.value,
            line: 2,
            text: "// eslint-disable-next-line hone/no-class-authoring",
            reach: "one-clause",
          },
        ],
      },
    });
  });
});

describe("lineSnippet", () => {
  it("trims a line within the snippet limit", () => {
    const snippet = lineSnippet({ line: "    class Widget {}  ", column: 5 });

    expect(snippet).toBe("class Widget {}");
  });

  it("cuts a line past the snippet limit at the column, behind the cut mark", () => {
    const snippet = lineSnippet({
      line: `  ${LIMIT_LONG_LINE}class Flagged {}`,
      column: 203,
    });

    expect(snippet).toBe("…class Flagged {}");
  });
});

describe("hitsCutFrom", () => {
  it("anchors each rule hit at its line and zero-based column, with the snippet cut from its line", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const abstractSyntaxAddress = createClauseAddress("CD-14#abstract-syntax");
    assert(abstractSyntaxAddress.outcome === "ok");
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const hits = hitsCutFrom({
      file: filePath.value,
      ruleHits: [
        { clause: classSyntaxAddress.value, line: 1, column: 1 },
        { clause: abstractSyntaxAddress.value, line: 2, column: 3 },
      ],
      lines: ["class Widget {}", "  abstract class Shape {}"],
    });

    expect(hits).toEqual([
      {
        clause: classSyntaxAddress.value,
        file: filePath.value,
        anchor: { line: 1, column: 0 },
        snippet: "class Widget {}",
      },
      {
        clause: abstractSyntaxAddress.value,
        file: filePath.value,
        anchor: { line: 2, column: 2 },
        snippet: "abstract class Shape {}",
      },
    ]);
  });

  it("cuts the empty snippet for a hit on a line past the end of the source", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const hits = hitsCutFrom({
      file: filePath.value,
      ruleHits: [{ clause: classSyntaxAddress.value, line: 3, column: 1 }],
      lines: ["first;"],
    });

    expect(hits).toEqual([
      {
        clause: classSyntaxAddress.value,
        file: filePath.value,
        anchor: { line: 3, column: 0 },
        snippet: "",
      },
    ]);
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
        ruleHits: [{ check: "authored-class-or-this#class-keyword", line: 2, column: 5 }],
        nativeExceptions: [],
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
      ruleHits: [{ check: "authored-class-or-this#class-keyword", line: 2, column: 3 }],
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
});
