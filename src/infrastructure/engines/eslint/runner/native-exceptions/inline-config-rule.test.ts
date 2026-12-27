import { describe, expect, it, vi } from "vitest";

import { createInlineConfigPlugin, mapCommentToMessageId } from "./inline-config-rule.ts";

describe("mapCommentToMessageId", () => {
  it.each([
    { text: " eslint-disable", expected: "inline-disable" },
    { text: " eslint-disable no-class", expected: "inline-disable" },
    { text: " eslint-disable no-other", expected: "not-reported" },
    { text: " eslint-enable", expected: "inline-enable" },
    { text: " eslint-enable no-class", expected: "inline-enable" },
    { text: " eslint-enable no-other", expected: "not-reported" },
    { text: " eslint no-class: off", expected: "inline-rule-config" },
    { text: " eslint no-other: off", expected: "not-reported" },
    { text: " plain words", expected: "not-reported" },
  ])("gives $expected for the comment '$text' when no-class is selected", ({ text, expected }) => {
    const ruleIds = ["no-class"];

    const messageId = mapCommentToMessageId({ text, ruleIds });

    expect(messageId).toBe(expected);
  });
});

describe("createInlineConfigPlugin", () => {
  it("reports a line comment disabling a selected rule as inline-disable, carrying the comment's text", () => {
    const comment = { type: "Line", value: " eslint-disable no-class" };
    const report = vi.fn();
    const listeners = createInlineConfigPlugin({ ruleIds: ["no-class"] }).rules[
      "inline-config"
    ].create({ sourceCode: { getInlineConfigNodes: () => [comment] }, report });

    listeners.Program({ type: "Program" });

    expect(report.mock.calls).toEqual([
      [
        {
          node: comment,
          messageId: "inline-disable",
          data: { text: "// eslint-disable no-class" },
        },
      ],
    ]);
  });

  it("reports each comment of the file, each naming its own selected rule", () => {
    const first = { type: "Line", value: " eslint-disable-line no-class" };
    const second = { type: "Block", value: " eslint-disable no-loop " };
    const report = vi.fn();
    const listeners = createInlineConfigPlugin({ ruleIds: ["no-class", "no-loop"] }).rules[
      "inline-config"
    ].create({ sourceCode: { getInlineConfigNodes: () => [first, second] }, report });

    listeners.Program({ type: "Program" });

    expect(report.mock.calls).toEqual([
      [
        {
          node: first,
          messageId: "inline-disable",
          data: { text: "// eslint-disable-line no-class" },
        },
      ],
      [
        {
          node: second,
          messageId: "inline-disable",
          data: { text: "/* eslint-disable no-loop */" },
        },
      ],
    ]);
  });

  it("gives a block comment's text between its delimiters", () => {
    const comment = { type: "Block", value: " eslint-disable " };
    const report = vi.fn();
    const listeners = createInlineConfigPlugin({ ruleIds: ["no-class"] }).rules[
      "inline-config"
    ].create({ sourceCode: { getInlineConfigNodes: () => [comment] }, report });

    listeners.Program({ type: "Program" });

    expect(report.mock.calls).toEqual([
      [{ node: comment, messageId: "inline-disable", data: { text: "/* eslint-disable */" } }],
    ]);
  });

  it("reports nothing for a comment that names no selected rule", () => {
    const comment = { type: "Line", value: " eslint-disable no-other" };
    const report = vi.fn();
    const listeners = createInlineConfigPlugin({ ruleIds: ["no-class"] }).rules[
      "inline-config"
    ].create({ sourceCode: { getInlineConfigNodes: () => [comment] }, report });

    listeners.Program({ type: "Program" });

    expect(report.mock.calls).toEqual([]);
  });

  it("reports the program as inline-config-unreadable when its comments cannot be read", () => {
    const program = { type: "Program" };
    const report = vi.fn();
    const listeners = createInlineConfigPlugin({ ruleIds: ["no-class"] }).rules[
      "inline-config"
    ].create({ sourceCode: {}, report });

    listeners.Program(program);

    expect(report.mock.calls).toEqual([[{ node: program, messageId: "inline-config-unreadable" }]]);
  });
});
