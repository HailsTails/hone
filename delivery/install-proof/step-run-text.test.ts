import { describe, expect, it } from "vitest";

import { mapCauseToText, mapRunToText } from "./step-run-text.ts";

describe("mapCauseToText", () => {
  it.each([
    {
      cause: { kind: "directory-not-absolute", directory: "scratch/audit" },
      pattern: /\bscratch\/audit\b/u,
    },
    {
      cause: {
        kind: "run-failed",
        failure: {
          kind: "launch-failed",
          parserText: { kind: "parser-text", parser: "node", text: "spawn ENOENT" },
          stdout: "",
          stderr: "",
        },
      },
      pattern: /\bspawn ENOENT\b/u,
    },
  ] as const)("names the data of a $cause.kind cause", ({ cause, pattern }) => {
    const text = mapCauseToText({ cause });

    expect(text).toMatch(pattern);
  });
});

describe("mapRunToText", () => {
  it.each([
    {
      run: { outcome: "exited", exitCode: 2, output: "first\nsecond" },
      pattern: /\b2\b.*"first\\nsecond"/u,
    },
    {
      run: {
        outcome: "not-exited",
        cause: { kind: "directory-not-absolute", directory: "scratch/audit" },
      },
      pattern: /\bscratch\/audit\b/u,
    },
  ] as const)("names the data of a run that $run.outcome", ({ run, pattern }) => {
    const text = mapRunToText({ run });

    expect(text).toMatch(pattern);
  });
});
