import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { listDivergentBindings, listUnreportedBindings } from "./binding-invariants.ts";
import { createRuleContent } from "./rule-content.ts";
import type { AuthorisedLocationKind } from "./symptom-catalogue.ts";

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

describe("listDivergentBindings", () => {
  it("lists nothing for a symptom whose authorised-location correct uses bind alike", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" };

    const faults = listDivergentBindings({
      symptom,
      correctUses: [
        {
          situation: "the adapter for that outside party",
          kind: AUTHORISED_LOCATION,
          binds: ["outside-party"],
        },
        {
          situation: "a vendored copy",
          kind: AUTHORISED_LOCATION,
          binds: ["outside-party"],
        },
      ],
    });

    expect(faults).toEqual([]);
  });

  it("lists a symptom whose authorised-location correct uses bind differently", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" };

    const faults = listDivergentBindings({
      symptom,
      correctUses: [
        {
          situation: "the adapter for that outside party",
          kind: AUTHORISED_LOCATION,
          binds: ["outside-party"],
        },
        { situation: "a test", kind: AUTHORISED_LOCATION, binds: [] },
      ],
    });

    expect(faults).toEqual([
      { kind: "divergent-bindings", symptom: "outside-import-past-a-boundary" },
    ]);
  });
});

describe("listUnreportedBindings", () => {
  it("lists nothing when a symptom binds what some check of it reports, and other checks report nothing", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            symptoms: [],
            checks: [
              {
                name: "unlisted-cast-site",
                symptom,
                page: "claimed-type/unlisted-cast-site.md",
                forms: [],
                findingSpecifics: ["target-type"],
              },
              {
                name: "non-null-assertions",
                symptom,
                page: "claimed-type/non-null-assertions.md",
                forms: [],
                findingSpecifics: [],
              },
            ],
            recipes: [],
            cases: [],
            namedBans: [],
            principles: [],
            rules: [],
            recordKinds: [],
            reviewOnlyChecks: [],
          },
        },
      ],
    });

    const faults = listUnreportedBindings({
      symptom,
      correctUses: [
        { situation: "the adapter", kind: AUTHORISED_LOCATION, binds: ["target-type"] },
      ],
      content,
    });

    expect(faults).toEqual([]);
  });

  it("lists a specific a symptom binds that none of its checks reports", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            symptoms: [],
            checks: [
              {
                name: "import-or-require",
                symptom,
                page: "outside-import-past-a-boundary/import-or-require.md",
                forms: [],
                findingSpecifics: [],
              },
              {
                name: "dynamic-import",
                symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
                page: "loop-keyword/dynamic-import.md",
                forms: [],
                findingSpecifics: ["outside-party"],
              },
            ],
            recipes: [],
            cases: [],
            namedBans: [],
            principles: [],
            rules: [],
            recordKinds: [],
            reviewOnlyChecks: [],
          },
        },
      ],
    });

    const faults = listUnreportedBindings({
      symptom,
      correctUses: [
        {
          situation: "the adapter for that outside party",
          kind: AUTHORISED_LOCATION,
          binds: ["outside-party"],
        },
      ],
      content,
    });

    expect(faults).toEqual([
      {
        kind: "binding-not-reported",
        symptom: "outside-import-past-a-boundary",
        specific: "outside-party",
      },
    ]);
  });
});
