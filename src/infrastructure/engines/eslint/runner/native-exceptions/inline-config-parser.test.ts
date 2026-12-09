import { describe, expect, it } from "vitest";

import { parseInlineConfigComment } from "./inline-config-parser.ts";

describe("parseInlineConfigComment", () => {
  it.each([
    { text: " eslint-disable ", parsed: { kind: "disable", ruleIds: [], closing: "by-enable" } },
    {
      text: " eslint-disable hone/no-class-authoring, no-console -- generated ",
      parsed: {
        kind: "disable",
        ruleIds: ["hone/no-class-authoring", "no-console"],
        closing: "by-enable",
      },
    },
    {
      text: " eslint-disable-line hone/no-class-authoring",
      parsed: { kind: "disable", ruleIds: ["hone/no-class-authoring"], closing: "on-its-lines" },
    },
    {
      text: " eslint-disable-next-line hone/no-class-authoring",
      parsed: { kind: "disable", ruleIds: ["hone/no-class-authoring"], closing: "on-its-lines" },
    },
    { text: " eslint-enable ", parsed: { kind: "enable", ruleIds: [] } },
    {
      text: " eslint-enable hone/no-class-authoring ",
      parsed: { kind: "enable", ruleIds: ["hone/no-class-authoring"] },
    },
    {
      text: ' eslint hone/no-class-authoring: "off", no-console: 0 ',
      parsed: { kind: "rule-config", ruleIds: ["hone/no-class-authoring", "no-console"] },
    },
  ])("parses the comment '$text' as $parsed.kind", ({ text, parsed }) => {
    const observed = parseInlineConfigComment({ text });

    expect(observed).toEqual(parsed);
  });

  it.each([
    " global foo ",
    " globals foo ",
    " exported foo ",
    " eslint-env node ",
    " not a directive ",
  ])("parses the comment '%s' as not an exception", (text) => {
    const observed = parseInlineConfigComment({ text });

    expect(observed).toEqual({ kind: "not-an-exception" });
  });

  it("parses an eslint comment whose configuration does not parse as an unparseable rule config", () => {
    const observed = parseInlineConfigComment({ text: " eslint hone/no-class-authoring: [ " });

    expect(observed).toEqual({ kind: "unparseable-rule-config" });
  });
});
