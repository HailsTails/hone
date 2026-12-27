import { describe, expect, it } from "vitest";

import {
  mapEntryLoadFailureToDetail,
  mapPluginBuildFailureToMessage,
} from "./entry-load-failure-text.ts";

describe("mapEntryLoadFailureToDetail", () => {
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
          context: "catalogue",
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
    const text = mapEntryLoadFailureToDetail({ failure });

    expect(text).toMatch(word);
  });
});

describe("mapPluginBuildFailureToMessage", () => {
  it.each([
    {
      failure: {
        kind: "load-failed",
        failure: { kind: "file-unreadable", path: "/install/rules/a.json", detail: "EACCES" },
      },
      word: /^@hailstails\/hone\/eslint-plugin\b[^\n]*\bload failure: file-unreadable \/install\/rules\/a\.json\b[^\n]*\bEACCES$/u,
    },
    {
      failure: {
        kind: "run-load-failed",
        failure: {
          context: "catalogue",
          failure: { kind: "symptom-unheld", symptom: { ruleSet: "hone", name: "loop-keyword" } },
        },
      },
      word: /^@hailstails\/hone\/eslint-plugin\b[^\n]*\bload failure: symptom-unheld loop-keyword\b/u,
    },
  ] as const)(
    "names the plugin and gives $failure.kind as a load failure line",
    ({ failure, word }) => {
      const message = mapPluginBuildFailureToMessage({ failure });

      expect(message).toMatch(word);
    },
  );
});
