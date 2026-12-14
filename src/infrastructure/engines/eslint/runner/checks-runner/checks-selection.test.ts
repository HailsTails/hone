import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { ruleSetNameOf } from "../../../../../domain/rule-set/rule-set-name-of.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import type { PluginCheck } from "../hone-plugin/check-rule-id.ts";
import type { SelectedNamedCheck } from "./checks-run-types.ts";
import { createSelectedNamedChecks, mapFileToReachedChecks } from "./checks-selection.ts";

const TEAM = { name: ruleSetNameOf("team") };

const EXPLICIT_ANY: PluginCheck = {
  name: "explicit-any",
  symptom: { name: "untyped-value", title: "Untyped value", ruleSet: "hone" },
  engines: [{ name: "eslint" }],
};

const TEAM_EXPLICIT_ANY: PluginCheck = {
  ...EXPLICIT_ANY,
  symptom: { ...EXPLICIT_ANY.symptom, ruleSet: TEAM },
};

const TEAM_PROJECTED = {
  ruleSet: TEAM,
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
};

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
          address: "untyped-value#explicit-any",
          symptom: "untyped-value",
          ruleId: "hone/untyped-value#explicit-any",
          options: [],
          scope: "unit-tests",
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
    const selected = createSelectedNamedChecks({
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
    const selected = createSelectedNamedChecks({
      checks: [EXPLICIT_ANY],
      projected: [TEAM_PROJECTED],
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: "the rule team/no-any names no check of the catalogue that runs on ESLint",
      },
    });
  });

  it("retains the team's projected rule id and rule set and resolves it to the named check", () => {
    const selected = createSelectedNamedChecks({
      checks: [EXPLICIT_ANY, TEAM_EXPLICIT_ANY],
      projected: [
        {
          ruleSet: TEAM,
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
        },
      ],
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TEAM,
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
