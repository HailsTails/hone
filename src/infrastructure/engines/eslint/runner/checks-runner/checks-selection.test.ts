import { assert, describe, expect, it } from "vitest";

import type { TeamRuleSet } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import type { PluginCheck } from "../hone-plugin/check-rule-id.ts";
import { selectedNamedChecksOf } from "./checks-selection.ts";

const EXPLICIT_ANY: PluginCheck = {
  name: "explicit-any",
  symptom: { name: "untyped-value", title: "Untyped value", ruleSet: "hone" },
  engines: [{ name: "eslint" }],
};

const createTeamProjected = (request: { readonly team: TeamRuleSet }) => ({
  ruleSet: request.team,
  symptom: "untyped-value",
  check: "explicit-any",
  ruleId: "team/no-any",
  options: [],
  plugin: {
    namespace: "team",
    rule: "no-any",
    module: "plugin.ts",
    pieceRoot: "/repo/tools/team",
  },
});

describe("selectedNamedChecksOf", () => {
  it("gives each projected check its address, rule id and options", () => {
    const selected = selectedNamedChecksOf({
      checks: [EXPLICIT_ANY],
      projected: [
        {
          ruleSet: "hone",
          symptom: "untyped-value",
          check: "explicit-any",
          ruleId: "hone/untyped-value#explicit-any",
          options: [{ ignoreRestArgs: true }],
        },
      ],
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: "hone",
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "hone/untyped-value#explicit-any",
          options: [{ ignoreRestArgs: true }],
        },
      ],
    });
  });

  it("fails for a projected rule id that names no check of the catalogue that runs on ESLint", () => {
    const selected = selectedNamedChecksOf({
      checks: [EXPLICIT_ANY],
      projected: [
        {
          ruleSet: "hone",
          symptom: "untyped-value",
          check: "gone",
          ruleId: "hone/untyped-value#gone",
          options: [],
        },
      ],
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail:
          "the rule hone/untyped-value#gone names no check of the catalogue that runs on ESLint",
      },
    });
  });

  it("does not resolve a team's projected rule to Hone's check of the same address", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamProjected = createTeamProjected({ team: { name: team.value } });

    const selected = selectedNamedChecksOf({ checks: [EXPLICIT_ANY], projected: [teamProjected] });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: "the rule team/no-any names no check of the catalogue that runs on ESLint",
      },
    });
  });

  it("retains the team's projected rule id and rule set and resolves it to the named check", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamExplicitAny: PluginCheck = {
      ...EXPLICIT_ANY,
      symptom: { ...EXPLICIT_ANY.symptom, ruleSet: { name: team.value } },
    };
    const teamProjected = createTeamProjected({ team: { name: team.value } });

    const selected = selectedNamedChecksOf({
      checks: [EXPLICIT_ANY, teamExplicitAny],
      projected: [teamProjected],
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: { name: "team" },
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "team/no-any",
          options: [],
        },
      ],
    });
  });
});
