import { describe, expect, it } from "vitest";

import { mapEslintPluginFailureToText } from "./eslint-plugin-failure-text.ts";

describe("mapEslintPluginFailureToText", () => {
  it.each([
    {
      failure: {
        kind: "load-failed",
        failure: { kind: "file-unreadable", path: "/install/rules/a.json", detail: "EACCES" },
      },
      word: /^load failure: file-unreadable \/install\/rules\/a\.json\b.*\bEACCES\n$/u,
    },
    {
      failure: {
        kind: "run-load-failed",
        failure: {
          context: "shared",
          failure: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
        },
      },
      word: /^load failure: symptom-unheld loop-keyword\b/u,
    },
  ] as const)("words $failure.kind with its load failure line", ({ failure, word }) => {
    const text = mapEslintPluginFailureToText({ failure });

    expect(text).toMatch(word);
  });
});
