import { describe, expect, it, vi } from "vitest";

import type { Check } from "../../src/domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../src/domain/rule-set/rule-set-facts.ts";
import { type RunCheck, runEngineChecksConformance } from "./engine-checks-conformance.ts";

const CHECKS: readonly Check[] = [
  {
    name: "for-of",
    symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    page: "loop-keyword/for-of.md",
    engines: [{ name: "walker" }],
    forms: [],
    findingSpecifics: [],
  },
  {
    name: "while",
    symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    page: "loop-keyword/while.md",
    engines: [{ name: "walker" }],
    forms: [],
    findingSpecifics: [],
  },
  {
    name: "do",
    symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    page: "loop-keyword/do.md",
    engines: [{ name: "eslint" }],
    forms: [],
    findingSpecifics: [],
  },
];

describe("runEngineChecksConformance", () => {
  it("runs each check the engine has, and gathers what each got wrong", async () => {
    const runCheck = vi
      .fn<RunCheck<string>>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: [
          {
            check: "loop-keyword#for-of",
            caseName: "a list",
            expectedLines: [3],
            flaggedLines: [],
          },
        ],
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: [
          {
            check: "loop-keyword#while",
            caseName: "a queue",
            expectedLines: [],
            flaggedLines: [7],
          },
        ],
      });

    const conformance = await runEngineChecksConformance({
      engine: "walker",
      catalogue: { outcome: "ok", value: { held: "catalogue", catalogue: { checks: CHECKS } } },
      runCheck,
    });

    expect(runCheck.mock.calls).toEqual([["loop-keyword#for-of"], ["loop-keyword#while"]]);
    expect(conformance).toEqual({
      outcome: "ok",
      value: [
        { check: "loop-keyword#for-of", caseName: "a list", expectedLines: [3], flaggedLines: [] },
        { check: "loop-keyword#while", caseName: "a queue", expectedLines: [], flaggedLines: [7] },
      ],
    });
  });

  it("names each check that could not run, with its problem", async () => {
    const conformance = await runEngineChecksConformance({
      engine: "walker",
      catalogue: { outcome: "ok", value: { held: "catalogue", catalogue: { checks: CHECKS } } },
      runCheck: vi
        .fn<RunCheck<string>>()
        .mockResolvedValueOnce({ outcome: "ok", value: [] })
        .mockResolvedValueOnce({ outcome: "failed", error: "no examples" }),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: {
        kind: "checks-unrun",
        checks: [{ check: "loop-keyword#while", problem: "no examples" }],
      },
    });
  });

  it.each([
    {
      name: "a catalogue that holds none of the engine's checks",
      holding: { held: "catalogue", catalogue: { checks: CHECKS } },
    },
    { name: "no catalogue", holding: { held: "none" } },
  ] as const)("fails on $name", async ({ holding }) => {
    const conformance = await runEngineChecksConformance({
      engine: "oxlint",
      catalogue: { outcome: "ok", value: holding },
      runCheck: vi.fn<RunCheck<string>>(),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: { kind: "no-checks", engine: "oxlint" },
    });
  });

  it("hands on why the catalogue could not be read", async () => {
    const failure = {
      kind: "file-unreadable",
      path: "/install/rules/loop-keyword.json",
      detail: "permission denied",
    } as const;

    const conformance = await runEngineChecksConformance({
      engine: "walker",
      catalogue: { outcome: "failed", error: failure },
      runCheck: vi.fn<RunCheck<string>>(),
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: { kind: "catalogue-unread", failure },
    });
  });
});
