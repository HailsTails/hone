import { describe, expect, it } from "vitest";

import { mapApiLoadFailureToDetail } from "./api-load-failure-text.ts";

describe("mapApiLoadFailureToDetail", () => {
  it.each([
    {
      failure: {
        kind: "load-failed",
        failure: { kind: "file-unreadable", path: "/install/rules/a.json", detail: "EACCES" },
      },
      word: /^file-unreadable \/install\/rules\/a\.json\b.*\bEACCES$/u,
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
    {
      failure: {
        kind: "run-load-failed",
        failure: {
          context: "engines",
          failure: {
            kind: "engine-failed",
            engine: "eslint",
            failures: [
              { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
              {
                kind: "plugin-conflict",
                detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
              },
            ],
          },
        },
      },
      word: /\bthe parser crashed\nload failure: [^\n]*\btwo plugins named acme$/u,
    },
  ] as const)("words $failure.kind with its load failure detail", ({ failure, word }) => {
    const text = mapApiLoadFailureToDetail({ failure });

    expect(text).toMatch(word);
  });
});
