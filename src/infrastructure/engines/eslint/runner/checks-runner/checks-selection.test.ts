import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import type { TeamRuleSet } from "../../../../../domain/rule-set/rule-set-identity-types.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import type { PluginCheck } from "../hone-plugin/check-rule-id.ts";
import type { SelectedNamedCheck } from "./checks-run-types.ts";
import { createSelectedNamedChecks, mapFileToReachedChecks } from "./checks-selection.ts";

const EXPLICIT_ANY: PluginCheck = {
  name: "explicit-any",
  symptom: { name: "untyped-value", title: "Untyped value", ruleSet: "hone" },
  engines: [{ name: "eslint" }],
};

const createTeamProjected = (request: { readonly team: TeamRuleSet }) => ({
  ruleSet: request.team,
  reported: [],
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

const UNSCOPED: Pick<SelectedNamedCheck, "address" | "scope"> = {
  address: "untyped-value#explicit-any",
};

const TESTS_ONLY: Pick<SelectedNamedCheck, "address" | "scope"> = {
  address: "test-switched-off#skipped-tests",
  scope: "tests",
};

const UNIT_TESTS_ONLY: Pick<SelectedNamedCheck, "address" | "scope"> = {
  address: "test-switched-off#focused-tests",
  scope: "unit-tests",
};

const PRODUCTION_ONLY: Pick<SelectedNamedCheck, "address" | "scope"> = {
  address: "authored-class-or-this#class-keyword",
  scope: "production",
};

describe("createSelectedNamedChecks", () => {
  it("carries a projected check's scope", () => {
    const projected = [
      {
        ruleSet: "hone",
        reported: [],
        symptom: "untyped-value",
        check: "explicit-any",
        ruleId: "hone/untyped-value#explicit-any",
        options: [],
        scope: "unit-tests",
      },
    ] as const;

    const selected = createSelectedNamedChecks({ checks: [EXPLICIT_ANY], projected });

    expect(selected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: "hone",
          reported: [],
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "hone/untyped-value#explicit-any",
          options: [],
          scope: "unit-tests",
        },
      ],
    });
  });

  it("carries the options a projected check has for each folder", () => {
    const projected = [
      {
        ruleSet: "hone",
        reported: [],
        symptom: "untyped-value",
        check: "explicit-any",
        ruleId: "hone/untyped-value#explicit-any",
        options: [],
        folderOptions: [{ folder: ".", options: ["snake_case"] }],
      },
    ] as const;

    const selected = createSelectedNamedChecks({ checks: [EXPLICIT_ANY], projected });

    expect(selected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: "hone",
          reported: [],
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "hone/untyped-value#explicit-any",
          options: [],
          folderOptions: [{ folder: ".", options: ["snake_case"] }],
        },
      ],
    });
  });

  it("carries what a projected check reports", () => {
    const projected = [
      {
        ruleSet: "hone",
        reported: ["flagged-name"],
        symptom: "untyped-value",
        check: "explicit-any",
        ruleId: "hone/untyped-value#explicit-any",
        options: [],
      },
    ] as const;

    const selected = createSelectedNamedChecks({ checks: [EXPLICIT_ANY], projected });

    expect(selected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: "hone",
          reported: ["flagged-name"],
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "hone/untyped-value#explicit-any",
          options: [],
        },
      ],
    });
  });

  it("gives each projected check its address, rule id and options", () => {
    const selected = createSelectedNamedChecks({
      checks: [EXPLICIT_ANY],
      projected: [
        {
          ruleSet: "hone",
          reported: [],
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
          reported: [],
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "hone/untyped-value#explicit-any",
          options: [{ ignoreRestArgs: true }],
        },
      ],
    });
  });

  it("fails for a projected rule id that names no check of the catalogue that runs on ESLint", () => {
    const selected = createSelectedNamedChecks({
      checks: [EXPLICIT_ANY],
      projected: [
        {
          ruleSet: "hone",
          reported: [],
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
        detail: { kind: "rule-without-check", ruleId: "hone/untyped-value#gone" },
      },
    });
  });

  it("does not resolve a team's projected rule to Hone's check of the same address", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamProjected = createTeamProjected({ team: { name: team.value } });

    const selected = createSelectedNamedChecks({
      checks: [EXPLICIT_ANY],
      projected: [teamProjected],
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "rule-without-check", ruleId: "team/no-any" },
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

    const selected = createSelectedNamedChecks({
      checks: [EXPLICIT_ANY, teamExplicitAny],
      projected: [teamProjected],
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: { name: "team" },
          reported: [],
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "team/no-any",
          options: [],
        },
      ],
    });
  });
});

describe("mapFileToReachedChecks", () => {
  it.each([
    { file: "src/order.ts", reached: [UNSCOPED, PRODUCTION_ONLY] },
    { file: "src/order.test.ts", reached: [UNSCOPED, TESTS_ONLY, UNIT_TESTS_ONLY] },
    { file: "src/order.integration.test.ts", reached: [UNSCOPED, TESTS_ONLY] },
    { file: "src/order.d.ts", reached: [UNSCOPED] },
  ] as const)("keeps the checks whose scope reaches $file", ({ file, reached }) => {
    const path = createRepoPath(file);
    assert(path.outcome === "ok");

    const kept = mapFileToReachedChecks({
      selected: [UNSCOPED, TESTS_ONLY, UNIT_TESTS_ONLY, PRODUCTION_ONLY],
      file: path.value,
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(kept).toEqual(reached);
  });
});
