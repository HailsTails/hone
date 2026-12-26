import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { mapDisabledChecks } from "./inline.ts";

describe("mapDisabledChecks", () => {
  it("recognizes the ESLint spelling of a native Oxlint rule in a scanned directive", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const text = "// eslint-disable-next-line @typescript-eslint/no-explicit-any -- justification";
    const file = createRepoPath("index.ts");
    assert(file.outcome === "ok");

    const observed = mapDisabledChecks({
      text,
      file: file.value,
      line: 1,
      rules: [
        {
          rule: { kind: "native", id: "typescript/no-explicit-any", options: [] },
          binding: {
            ruleSet: TOOL_RULE_SET,
            engine: "oxlint",
            checkOptions: { kind: "piece" },
            address: "untyped-value#explicit-any",
            pieceRoot: "/install/explicit-any",
            anchor: { kind: "keyword", keyword: "any" },
            settings: { rule: "typescript/no-explicit-any" },
            settingValues: {},
            edition: firstEdition.value,
          },
        },
      ],
    });

    expect(observed).toEqual([
      {
        kind: "inline-disable",
        file: file.value,
        line: 1,
        text,
        check: "untyped-value#explicit-any",
        reach: "one-check",
        extent: "lines",
      },
    ]);
  });

  it.each([
    {
      text: "/* eslint-disable typescript/no-explicit-any */",
      reach: "one-check",
      extent: "to-end-of-file",
    },
    { text: "/* oxlint-disable */", reach: "every-selected-check", extent: "to-end-of-file" },
    {
      text: "// oxlint-disable-line typescript/no-explicit-any",
      reach: "one-check",
      extent: "lines",
    },
  ])("reads $text as reaching $extent", ({ text, reach, extent }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("index.ts");
    assert(file.outcome === "ok");

    const observed = mapDisabledChecks({
      text,
      file: file.value,
      line: 1,
      rules: [
        {
          rule: { kind: "native", id: "typescript/no-explicit-any", options: [] },
          binding: {
            ruleSet: TOOL_RULE_SET,
            engine: "oxlint",
            checkOptions: { kind: "piece" },
            address: "untyped-value#explicit-any",
            pieceRoot: "/install/explicit-any",
            anchor: { kind: "keyword", keyword: "any" },
            settings: { rule: "typescript/no-explicit-any" },
            settingValues: {},
            edition: firstEdition.value,
          },
        },
      ],
    });

    expect(observed).toEqual([
      {
        kind: "inline-disable",
        file: file.value,
        line: 1,
        text,
        check: "untyped-value#explicit-any",
        reach,
        extent,
      },
    ]);
  });

  it("reads a typed rule's short name as disabling its check", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath("index.ts");
    assert(file.outcome === "ok");
    const text = "// oxlint-disable-next-line no-unsafe-assignment";

    const observed = mapDisabledChecks({
      text,
      file: file.value,
      line: 1,
      rules: [
        {
          rule: { kind: "typed", id: "typescript/no-unsafe-assignment", options: [] },
          binding: {
            ruleSet: TOOL_RULE_SET,
            engine: "oxlint",
            checkOptions: { kind: "piece" },
            address: "untyped-value#assigned-any",
            pieceRoot: "/install/assigned-any",
            anchor: { kind: "keyword", keyword: "=" },
            settings: { rule: "typescript/no-unsafe-assignment" },
            settingValues: {},
            edition: firstEdition.value,
          },
        },
      ],
    });

    expect(observed).toEqual([
      {
        kind: "inline-disable",
        file: file.value,
        line: 1,
        text,
        check: "untyped-value#assigned-any",
        reach: "one-check",
        extent: "lines",
      },
    ]);
  });
});
