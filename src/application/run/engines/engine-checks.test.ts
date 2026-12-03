import { describe, expect, it } from "vitest";

import type { HeldChecks } from "../../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { mapCataloguesToEngineChecks, mapHeldChecksToEngineChecks } from "./engine-checks.ts";

describe("mapHeldChecksToEngineChecks", () => {
  it("gives each held check with the title of its symptom", () => {
    const held: HeldChecks<"title"> = [
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        page: "loop-keyword/for-of.md",
        forms: [],
        findingSpecifics: [],
        engines: [{ name: "walker" }],
        heldSymptom: { title: "Loop keyword" },
      },
    ];

    const engineChecks = mapHeldChecksToEngineChecks({ held });

    expect(engineChecks).toEqual([
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
        engines: [{ name: "walker" }],
      },
    ]);
  });
});

describe("mapCataloguesToEngineChecks", () => {
  it("gives a check the title of the symptom another catalogue holds", () => {
    const symptoms: Pick<SymptomCatalogue, "checks" | "symptoms"> = {
      symptoms: [
        {
          ruleSet: TOOL_RULE_SET,
          name: "loop-keyword",
          title: "Loop keyword",
          seen: "seen",
          mayIndicate: [],
          breachUsuallySits: "somewhere",
          recipes: [],
          correctUses: [],
        },
      ],
      checks: [],
    };
    const checks: Pick<SymptomCatalogue, "checks" | "symptoms"> = {
      symptoms: [],
      checks: [
        {
          name: "for-of",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
          page: "loop-keyword/for-of.md",
          forms: [],
          findingSpecifics: [],
          engines: [{ name: "walker" }],
        },
      ],
    };

    const engineChecks = mapCataloguesToEngineChecks({ catalogues: [symptoms, checks] });

    expect(engineChecks).toEqual({
      outcome: "ok",
      value: [
        {
          name: "for-of",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
          engines: [{ name: "walker" }],
        },
      ],
    });
  });

  it("fails naming the symptom a check names and no catalogue holds", () => {
    const catalogue: Pick<SymptomCatalogue, "checks" | "symptoms"> = {
      symptoms: [],
      checks: [
        {
          name: "for-of",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
          page: "loop-keyword/for-of.md",
          forms: [],
          findingSpecifics: [],
          engines: [{ name: "walker" }],
        },
      ],
    };

    const engineChecks = mapCataloguesToEngineChecks({ catalogues: [catalogue] });

    expect(engineChecks).toEqual({
      outcome: "failed",
      error: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
    });
  });
});
