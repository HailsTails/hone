import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createClauseId } from "../../../../../domain/rule-set/create-clause-id.ts";
import { createDisciplineId } from "../../../../../domain/rule-set/create-discipline-id.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import { readEslintCheckOptions, readLegacyEslintCheckOptions } from "./check-options.ts";

describe("readEslintCheckOptions", () => {
  it("maps Hone's parameter policy to ESLint's rule arguments", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;

    const options = readEslintCheckOptions({
      edition,
      settings: { pluginModule: "max-params.ts", pluginNamespace: "hone", rule: "max-params" },
      checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
    });

    expect(options).toEqual([{ max: 2, countVoidThis: true }]);
  });
});

describe("readLegacyEslintCheckOptions", () => {
  it("gives the piece's own options when no Hone check is named", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const discipline = createDisciplineId("CD-1");
    assert(discipline.outcome === "ok");
    const clause = createClauseId("arguments");
    assert(clause.outcome === "ok");

    const options = readLegacyEslintCheckOptions({
      address: { ruleSet: TOOL_RULE_SET, discipline: discipline.value, clause: clause.value },
      edition: edition.value,
      settings: {
        pluginModule: "max-params.ts",
        pluginNamespace: "hone",
        rule: "max-params",
        options: [{ max: 4 }],
      },
    });

    expect(options).toEqual([{ max: 4 }]);
  });

  it("gives Hone's options for the named check in Hone's own rule set", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const discipline = createDisciplineId("CD-1");
    assert(discipline.outcome === "ok");
    const clause = createClauseId("arguments");
    assert(clause.outcome === "ok");

    const options = readLegacyEslintCheckOptions({
      address: { ruleSet: TOOL_RULE_SET, discipline: discipline.value, clause: clause.value },
      edition: edition.value,
      settings: {
        pluginModule: "max-params.ts",
        pluginNamespace: "hone",
        rule: "max-params",
        authoredCheck: "positional-parameters#parameter-count",
        options: [{ max: 4 }],
      },
    });

    expect(options).toEqual([{ max: 2, countVoidThis: true }]);
  });

  it("gives the piece's own options for a named check in a team's rule set", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const discipline = createDisciplineId("CD-1");
    assert(discipline.outcome === "ok");
    const clause = createClauseId("arguments");
    assert(clause.outcome === "ok");

    const options = readLegacyEslintCheckOptions({
      address: {
        ruleSet: { name: name.value },
        discipline: discipline.value,
        clause: clause.value,
      },
      edition: edition.value,
      settings: {
        pluginModule: "max-params.ts",
        pluginNamespace: "acme",
        rule: "max-params",
        authoredCheck: "positional-parameters#parameter-count",
        options: [{ max: 4 }],
      },
    });

    expect(options).toEqual([{ max: 4 }]);
  });
});
