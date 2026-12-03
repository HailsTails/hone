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
          binding: "check-file-and-outside-party",
        },
        {
          situation: "a vendored copy",
          kind: AUTHORISED_LOCATION,
          binding: "check-file-and-outside-party",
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
          binding: "check-file-and-outside-party",
        },
        { situation: "a test", kind: AUTHORISED_LOCATION, binding: "check-and-file" },
      ],
    });

    expect(faults).toEqual([
      { kind: "divergent-bindings", symptom: "outside-import-past-a-boundary" },
    ]);
  });
});

describe("listUnreportedBindings", () => {
  it("lists nothing when each check of a symptom that binds the outside party reports it", () => {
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
                findingSpecifics: ["outside-party"],
              },
            ],
            recipes: [],
            cases: [],
            namedBans: [],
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
          binding: "check-file-and-outside-party",
        },
      ],
      content,
    });

    expect(faults).toEqual([]);
  });

  it("lists each check of a symptom that binds the outside party whose findings do not report it", () => {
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
                findingSpecifics: [],
              },
            ],
            recipes: [],
            cases: [],
            namedBans: [],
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
          binding: "check-file-and-outside-party",
        },
      ],
      content,
    });

    expect(faults).toEqual([
      {
        kind: "binding-not-reported",
        symptom: "outside-import-past-a-boundary",
        check: "import-or-require",
      },
    ]);
  });

  it("lists nothing for a check whose symptom binds only the check and file", () => {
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
            ],
            recipes: [],
            cases: [],
            namedBans: [],
          },
        },
      ],
    });

    const faults = listUnreportedBindings({
      symptom,
      correctUses: [{ situation: "a test", kind: AUTHORISED_LOCATION, binding: "check-and-file" }],
      content,
    });

    expect(faults).toEqual([]);
  });
});
