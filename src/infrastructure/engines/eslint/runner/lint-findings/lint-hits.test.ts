import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createNamedMessageReading } from "./lint-hits.ts";

const FILE = "src/a.ts";

const createClassSyntax = (request: {
  readonly classSyntaxAddress: ClauseAddress;
}): { readonly ruleId: string; readonly clause: { readonly address: ClauseAddress } } => ({
  ruleId: "hone/no-class-authoring",
  clause: { address: request.classSyntaxAddress },
});

describe("createNamedMessageReading", () => {
  it("keeps each selected rule’s named identity and leaves an unrelated rule out", () => {
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const classSyntax = createClassSyntax({ classSyntaxAddress: classSyntaxAddress.value });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const reading = createNamedMessageReading({
      file: filePath.value,
      messages: [
        { ruleId: classSyntax.ruleId, line: 2, column: 5, message: "class found" },
        { ruleId: "no-console", line: 3, column: 1, message: "console found" },
      ],
      selected: [{ ruleId: classSyntax.ruleId, check: "authored-class-or-this#class-keyword" }],
    });

    expect(reading).toEqual({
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

    const reading = createNamedMessageReading({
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

    expect(reading).toEqual({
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

    const reading = createNamedMessageReading({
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

    expect(reading).toStrictEqual({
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

    const reading = createNamedMessageReading({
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

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "inline-config-unreadable", file: "src/a.ts" },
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

describe("createNamedMessageReading, how far an inline disable reaches", () => {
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

    const reading = createNamedMessageReading({
      file: filePath.value,
      messages,
      selected: [{ ruleId: classSyntax.ruleId, check: "authored-class-or-this#class-keyword" }],
    });

    expect(reading).toEqual({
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

describe("createNamedMessageReading, an inline rule config", () => {
  it("counts one that does not parse against every selected check", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const reading = createNamedMessageReading({
      file: filePath.value,
      messages: [
        {
          ruleId: INLINE_CONFIG,
          messageId: "inline-rule-config",
          line: 3,
          column: 1,
          message: "/* eslint no-console: [ */",
        },
      ],
      selected: [
        { ruleId: "hone/no-class-authoring", check: "authored-class-or-this#class-keyword" },
        { ruleId: "hone/naming", check: "name-off-its-casing#naming-convention" },
      ],
    });

    expect(reading).toStrictEqual({
      outcome: "ok",
      value: {
        ruleHits: [],
        nativeExceptions: [
          {
            kind: "inline-rule-config",
            check: "authored-class-or-this#class-keyword",
            file: "src/a.ts",
            line: 3,
            text: "/* eslint no-console: [ */",
          },
          {
            kind: "inline-rule-config",
            check: "name-off-its-casing#naming-convention",
            file: "src/a.ts",
            line: 3,
            text: "/* eslint no-console: [ */",
          },
        ],
      },
    });
  });
});
