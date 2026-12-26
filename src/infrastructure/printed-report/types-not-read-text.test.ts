import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapProgramStopToText, mapTsconfigRefusalToText } from "./types-not-read-text.ts";

describe("mapTsconfigRefusalToText", () => {
  it.each([
    {
      refusal: { kind: "parser-text", parser: "typescript", text: "Unknown option 'strickt'." },
      words: /^Unknown option 'strickt'\.$/u,
    },
    {
      refusal: { kind: "parser-text", parser: "oxlint", text: "Option baseUrl is removed" },
      words: /^Option baseUrl is removed$/u,
    },
  ] as const)("gives the words of a $refusal.kind refusal", ({ refusal, words }) => {
    const text = mapTsconfigRefusalToText({ refusal });

    expect(text).toMatch(words);
  });
});

describe("mapProgramStopToText", () => {
  it("gives the tsconfig and the words of what TypeScript threw", () => {
    const tsconfig = createRepoPath("web/tsconfig.json");
    assert(tsconfig.outcome === "ok");
    const thrown = { kind: "parser-text", parser: "typescript", text: "Debug Failure" } as const;

    const text = mapProgramStopToText({
      stop: { kind: "typescript-threw", tsconfig: tsconfig.value, thrown },
    });

    expect(text).toBe("web/tsconfig.json: Debug Failure");
  });

  it.each([
    {
      stop: {
        kind: "refused-elsewhere",
        file: "/elsewhere/tsconfig.json",
        refusal: { kind: "parser-text", parser: "oxlint", text: "Invalid tsconfig" },
      },
      words: /^\/elsewhere\/tsconfig\.json: Invalid tsconfig$/u,
    },
    {
      stop: {
        kind: "oxlint-run-failed",
        failure: {
          kind: "launch-failed",
          parserText: { kind: "parser-text", parser: "node", text: "spawnSync oxlint ENOENT" },
          stdout: "",
          stderr: "",
        },
      },
      words: /^spawnSync oxlint ENOENT$/u,
    },
    {
      stop: {
        kind: "oxlint-said",
        said: [
          { kind: "parser-text", parser: "oxlint", text: "out of memory" },
          { kind: "parser-text", parser: "oxlint", text: "tsgolint failed" },
        ],
      },
      words: /^out of memory; tsgolint failed$/u,
    },
    { stop: { kind: "oxlint-silent-exit", status: 3 }, words: /\b3$/u },
  ] as const)("gives the words of a $stop.kind stop", ({ stop, words }) => {
    const text = mapProgramStopToText({ stop });

    expect(text).toMatch(words);
  });
});
