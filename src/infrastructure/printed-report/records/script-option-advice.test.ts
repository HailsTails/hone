import { describe, expect, it } from "vitest";

import type { ScriptOptionCause } from "../../../domain/runner/runner-result-types.ts";
import { type ScriptOptionAdvice, scriptOptionAdviceOf } from "./script-option-advice.ts";

describe("scriptOptionAdviceOf", () => {
  it.each<{
    readonly name: string;
    readonly cause: ScriptOptionCause;
    readonly advice: ScriptOptionAdvice;
  }>([
    {
      name: "an option that weakens the whole run",
      cause: { kind: "weakens-run" },
      advice: {
        problem: expect.any(String),
        fix: expect.any(String),
      },
    },
    {
      name: "a command that is not the first of its script",
      cause: {
        kind: "after-another-command",
        command: "eslint",
        invocation: "eslint --rule x:off .",
      },
      advice: {
        problem: expect.stringMatching(/\beslint\b/u),
        fix: expect.stringContaining('"eslint --rule x:off ."'),
      },
    },
    {
      name: "a command behind a wrapper that is neither a package runner nor a setting",
      cause: { kind: "wrapped", command: "biome", wrapper: "env" },
      advice: {
        problem: expect.stringMatching(/"env".*\bbiome\b/u),
        fix: expect.stringMatching(/\bbiome\b/u),
      },
    },
    {
      name: "a script holding a quote with no partner",
      cause: { kind: "unreadable", command: "eslint" },
      advice: {
        problem: expect.stringMatching(/\beslint\b/u),
        fix: expect.any(String),
      },
    },
    {
      name: "a heredoc",
      cause: { kind: "unreadable-form", command: "eslint", form: "here-document" },
      advice: {
        problem: expect.stringMatching(/\bheredoc\b.*\beslint\b/u),
        fix: expect.any(String),
      },
    },
    {
      name: "command substitution",
      cause: { kind: "unreadable-form", command: "eslint", form: "command-substitution" },
      advice: {
        problem: expect.stringMatching(/\bcommand substitution\b.*\beslint\b/u),
        fix: expect.any(String),
      },
    },
  ])("gives, for $name, the problem and the fix", ({ cause, advice }) => {
    const given = scriptOptionAdviceOf({ cause });

    expect(given).toEqual(advice);
  });
});
