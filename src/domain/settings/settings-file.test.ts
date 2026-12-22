import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { createEslintConfigLookupChoice, createSettingsRuleSetNameFault } from "./settings-file.ts";

describe("createEslintConfigLookupChoice", () => {
  it("detects the ESLint configuration when the settings declare no lookup", () => {
    const declared = undefined;

    const choice = createEslintConfigLookupChoice({ declared });

    expect(choice).toEqual({ lookup: "detected" });
  });

  it("keeps a declared lookup as the settings wrote it", () => {
    const declared = "repository-root";

    const choice = createEslintConfigLookupChoice({ declared });

    expect(choice).toEqual({ lookup: "declared", value: "repository-root" });
  });
});

describe("createSettingsRuleSetNameFault", () => {
  it("refuses an explicitly reserved folder name in the declarations", () => {
    const names = ["debt"];

    const fault = createSettingsRuleSetNameFault({
      stage: "declared",
      names,
      reservedFolderNames: ["debt"],
    });

    expect(fault).toEqual({ kind: "reserved-rule-set-name", name: "debt" });
  });

  it("reports the two decoded names that collide", () => {
    const team = createRuleSetName("team");
    const web = createRuleSetName("team-web");
    assert(team.outcome === "ok");
    assert(web.outcome === "ok");

    const fault = createSettingsRuleSetNameFault({
      stage: "decoded",
      names: [team.value, web.value],
    });

    expect(fault).toEqual({ kind: "rule-set-name-collision", name: "team", other: "team-web" });
  });
});
