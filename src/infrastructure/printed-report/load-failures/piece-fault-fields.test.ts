import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { PieceFault } from "../../../domain/runner/piece-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { PIECE_FAULT_FIELDS } from "./piece-fault-fields.ts";

describe("PIECE_FAULT_FIELDS", () => {
  it.each([
    {
      fault: { kind: "piece-text", text: "the banned list is empty" },
      carried: /^the banned list is empty$/u,
    },
    {
      fault: { kind: "parser-text", parser: "json", text: "Unexpected token }" },
      carried: /^Unexpected token \}$/u,
    },
    {
      fault: { kind: "unconverted", text: "the observer is not a function" },
      carried: /^the observer is not a function$/u,
    },
    {
      fault: {
        kind: "setting-declaration-refused",
        check: "team-let#let",
        refusal: { kind: "choices-on-a-list", setting: "banned", settingKind: "text-list" },
      },
      carried: /\bteam-let#let\b.*\bbanned\b.*\btext-list\b/u,
    },
    {
      fault: { kind: "plugin-unloadable", path: "/install/plugin.ts", detail: "SyntaxError" },
      carried: /\/install\/plugin\.ts\b.*\bSyntaxError$/u,
    },
    {
      fault: {
        kind: "plugin-invalid",
        path: "/install/plugin.ts",
        fields: [
          { kind: "field-refused", path: ["default", "rules"], refusal: { kind: "missing" } },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      },
      carried: /\/install\/plugin\.ts\b[^\n]*✖ default\.rules\b[^\n]*\n✖ the module\b/u,
    },
    {
      fault: {
        kind: "settings-refused",
        fields: [
          { kind: "field-refused", path: ["pluginModule"], refusal: { kind: "missing" } },
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
        ],
      },
      carried: /✖ pluginModule\b[^\n]*\n✖ the settings\b/u,
    },
    {
      fault: {
        kind: "piece-declaration-refused",
        check: "ambient-randomness#direct-call",
        fields: [
          {
            kind: "field-refused",
            path: ["settings", "reuses"],
            refusal: { kind: "setting-held-by-implementation" },
          },
        ],
      },
      carried: /\bambient-randomness#direct-call\b[^\n]*✖ settings\.reuses\b/u,
    },
    {
      fault: {
        kind: "check-on-another-engine",
        address: "symptom-a#check-b",
        engine: "oxlint",
        runner: "eslint",
      },
      carried: /\bsymptom-a#check-b\b.*\boxlint\b.*\beslint\b/u,
    },
    {
      fault: { kind: "oxlint-plugin-on-team-check", address: "symptom-a#check-b" },
      carried: /\bsymptom-a#check-b\b/u,
    },
    {
      fault: { kind: "oxlint-naming-options-typed", address: "symptom-a#check-b" },
      carried: /\bsymptom-a#check-b\b/u,
    },
    {
      fault: {
        kind: "oxlint-rule-reads-no-types",
        rule: "eslint/no-console",
        untyped: ["eslint/max-params", "eslint/no-var"],
      },
      carried: /\beslint\/no-console\b.*\beslint\/max-params\b.*\beslint\/no-var$/u,
    },
    { fault: { kind: "namespace-reserved", namespace: "acme" }, carried: /\bacme\b/u },
    {
      fault: { kind: "rule-selected-twice", namespace: "acme", rule: "no-loops" },
      carried: /\bacme\/no-loops\b/u,
    },
    { fault: { kind: "piece-rule-missing", rule: "no-loops" }, carried: /\bno-loops\b/u },
    {
      fault: { kind: "rule-missing", reuses: "eslint", rule: "no-loops" },
      carried: /\bno-loops\b.*\beslint\b/u,
    },
    {
      fault: { kind: "source-unread", reuses: "typescript-eslint", rule: "no-loops" },
      carried: /\bno-loops\b.*\btypescript-eslint\b/u,
    },
    {
      fault: { kind: "rule-needs-types", reuses: "typescript-eslint", rule: "await-thenable" },
      carried: /\bawait-thenable\b/u,
    },
    {
      fault: {
        kind: "piece-module-unloadable",
        path: "/install/infrastructure/engines/walker/loop-keyword/loop-statement/first.ts",
        detail: "SyntaxError",
      },
      carried:
        /\/install\/infrastructure\/engines\/walker\/loop-keyword\/loop-statement\/first\.ts\b.*\bSyntaxError$/u,
    },
    {
      fault: {
        kind: "walker-answer-refused",
        contract: "observers",
        fields: [
          {
            kind: "field-refused",
            path: ["readNode"],
            refusal: { kind: "wrong-type", type: "function" },
          },
        ],
      },
      carried: /\bcreateObservers\b.*\breadNode\b/u,
    },
    {
      fault: { kind: "typed-answer-without-types" },
      carried: /"typed".*"types": "read"/u,
    },
    {
      fault: { kind: "untyped-answer-with-types", answered: "code-lines" },
      carried: /"types": "read".*not "code-lines"$/u,
    },
    {
      fault: { kind: "hit-outside-bindings", check: "example#second-check" },
      carried: /\bexample#second-check\b/u,
    },
  ] as const)("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({ table: PIECE_FAULT_FIELDS, wording: { failure: fault } });

    expect(text).toMatch(carried);
  });

  it.each([
    { contract: "module-check", member: /\bcheck\b/u },
    { contract: "prepared-check", member: /\bcreatePreparedCheck\b/u },
    { contract: "per-file-check", member: /\bcreatePerFileCheck\b/u },
    { contract: "file-check", member: /\bcreateFileCheck\b/u },
    { contract: "observers", member: /\bcreateObservers\b/u },
    { contract: "hits", member: /\bhits\b/u },
  ] as const)("names the $contract member whose answer is refused", ({ contract, member }) => {
    const text = mapFailureToText({
      table: PIECE_FAULT_FIELDS,
      wording: { failure: { kind: "walker-answer-refused", contract, fields: [] } },
    });

    expect(text).toMatch(member);
  });

  it.each(["namespace-held-by-hone", "namespace-not-owned"] as const)(
    "gives %s with the namespace, the rule set and what it may use instead",
    (kind) => {
      const ruleSet = createRuleSetName("acme");
      assert(ruleSet.outcome === "ok");
      const failure: PieceFault = {
        kind,
        namespace: "loops",
        ruleSet: ruleSet.value,
        prefix: "acme-",
      };

      const text = mapFailureToText({ table: PIECE_FAULT_FIELDS, wording: { failure } });

      expect(text).toMatch(/\bloops\b.*\bacme\b.*\bacme or acme-<name>$/u);
    },
  );
});
