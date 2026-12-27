import { describe, expect, it, vi } from "vitest";

import { WHOLE_FILE_LISTENER } from "../native-exceptions/inline-config-rule.ts";
import { type Rule, type SourceCode } from "../toolchain/eslint-instance.ts";
import {
  createMisnamedDisableRule,
  MISNAMED_DISABLE_RULE_ID,
  mapCommentsToMisnamed,
} from "./misnamed-disable-rule.ts";

const CHECK_RULE_IDS = ["hone/untyped-value#explicit-any"];

const LOC = { start: { line: 2, column: 0 }, end: { line: 2, column: 40 } };

describe("MISNAMED_DISABLE_RULE_ID", () => {
  it("is a rule of the tool's own namespace", () => {
    const ruleId = MISNAMED_DISABLE_RULE_ID;

    expect(ruleId).toBe("hone/misnamed-disable");
  });
});

describe("mapCommentsToMisnamed", () => {
  it("gives a comment that names an id of the tool's namespace that names no check, with the comment's text", () => {
    const comment = {
      type: "Line",
      value: " eslint-disable-next-line hone/no-class-authoring",
      loc: LOC,
    };

    const misnamed = mapCommentsToMisnamed({ comments: [comment], checkRuleIds: CHECK_RULE_IDS });

    expect(misnamed).toEqual([
      { comment, text: "// eslint-disable-next-line hone/no-class-authoring" },
    ]);
  });

  it("gives a block comment whose list holds one such id beside another plugin's rule", () => {
    const comment = {
      type: "Block",
      value: " eslint-disable no-console, hone/untyped-value#not-a-check ",
      loc: LOC,
    };

    const misnamed = mapCommentsToMisnamed({ comments: [comment], checkRuleIds: CHECK_RULE_IDS });

    expect(misnamed).toEqual([
      { comment, text: "/* eslint-disable no-console, hone/untyped-value#not-a-check */" },
    ]);
  });

  it("gives nothing for a comment that names a check's id, another plugin's rule, or no rule", () => {
    const comments = [
      {
        type: "Line",
        value: " eslint-disable-next-line hone/untyped-value#explicit-any",
        loc: LOC,
      },
      { type: "Block", value: " eslint-disable no-console ", loc: LOC },
      { type: "Line", value: " hone/no-class-authoring is gone", loc: LOC },
    ];

    const misnamed = mapCommentsToMisnamed({ comments, checkRuleIds: CHECK_RULE_IDS });

    expect(misnamed).toEqual([]);
  });

  it("skips a comment it cannot read and still gives the misnamed one after it", () => {
    const comment = { type: "Line", value: " eslint-disable hone/no-class-authoring", loc: LOC };
    const comments = [{ type: "Shebang", value: "/usr/bin/env node", loc: LOC }, comment];

    const misnamed = mapCommentsToMisnamed({ comments, checkRuleIds: CHECK_RULE_IDS });

    expect(misnamed).toEqual([{ comment, text: "// eslint-disable hone/no-class-authoring" }]);
  });
});

describe("createMisnamedDisableRule", () => {
  it("reports each misnamed comment of the file at the comment, with its text", () => {
    const report = vi.fn<Rule.RuleContext["report"]>();
    const getAllComments = vi.fn<SourceCode["getAllComments"]>().mockReturnValueOnce([
      { type: "Line", value: " eslint-disable-next-line hone/no-class-authoring", loc: LOC },
      {
        type: "Line",
        value: " eslint-disable-next-line hone/untyped-value#explicit-any",
        loc: LOC,
      },
    ]);
    const listener = createMisnamedDisableRule({ checkRuleIds: CHECK_RULE_IDS }).create({
      report,
      sourceCode: { getAllComments },
    });

    listener[WHOLE_FILE_LISTENER]();

    expect(report.mock.calls).toEqual([
      [
        {
          loc: LOC,
          messageId: "misnamed",
          data: { text: "// eslint-disable-next-line hone/no-class-authoring" },
        },
      ],
    ]);
  });
});
