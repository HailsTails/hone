import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import {
  createEslintConfigLookupChoice,
  createRuleSetNameCollisionFault,
  createSettingsReservedRuleSetNameFault,
} from "./settings-file.ts";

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

describe("createSettingsReservedRuleSetNameFault", () => {
  it.each([
    { names: ["debt"], fault: { kind: "reserved-rule-set-name", name: "debt" } },
    { names: ["debt", "hone-team"], fault: { kind: "reserved-rule-set-name", name: "hone-team" } },
    { names: ["team"], fault: undefined },
  ])("reports the reserved name among $names", ({ names, fault }) => {
    const reservedFolderNames = ["debt"];

    const actualFault = createSettingsReservedRuleSetNameFault({ names, reservedFolderNames });

    expect(actualFault).toEqual(fault);
  });
});

describe("createRuleSetNameCollisionFault", () => {
  it("reports the two names that collide", () => {
    const team = createRuleSetName("team");
    const web = createRuleSetName("team-web");
    assert(team.outcome === "ok");
    assert(web.outcome === "ok");

    const fault = createRuleSetNameCollisionFault({ names: [team.value, web.value] });

    expect(fault).toEqual({ kind: "rule-set-name-collision", name: "team", other: "team-web" });
  });

  it("does not refuse distinct names that share only their leading letters", () => {
    const team = createRuleSetName("team");
    const teammate = createRuleSetName("teammate");
    assert(team.outcome === "ok");
    assert(teammate.outcome === "ok");

    const fault = createRuleSetNameCollisionFault({ names: [team.value, teammate.value] });

    expect(fault).toBeUndefined();
  });
});
