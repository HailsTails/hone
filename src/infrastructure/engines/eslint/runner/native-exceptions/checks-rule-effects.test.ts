import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../../../domain/rule-set/discipline-id-of.ts";
import {
  allOffIn,
  type CheckedFile,
  enabledEverywhere,
  ignoreExceptionsOf,
  mapCheckedFileToSetting,
  overrideExceptionsOf,
  type RuleSetting,
  type RuleTarget,
} from "./checks-rule-effects.ts";

const CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-1"),
  clause: clauseIdOf("explicit-any"),
};

const FILE = "src/a.ts";

const NAMED: RuleTarget = { ruleId: "hone/a", clause: CLAUSE, check: "untyped-value#explicit-any" };

const UNNAMED: RuleTarget = { ruleId: "hone/a", clause: CLAUSE, check: undefined };

const enforcedIn = {
  states: [{ ruleId: "hone/a", state: { state: "configured", severity: 2, options: [] } }],
} satisfies Omit<CheckedFile, "file">;

const offIn = {
  states: [{ ruleId: "hone/a", state: { state: "configured", severity: 0, options: [] } }],
} satisfies Omit<CheckedFile, "file">;

const warnedIn = {
  states: [{ ruleId: "hone/a", state: { state: "configured", severity: 1, options: [] } }],
} satisfies Omit<CheckedFile, "file">;

const absentIn = {
  states: [{ ruleId: "hone/a", state: { state: "rule-absent" } }],
} satisfies Omit<CheckedFile, "file">;

describe("enabledEverywhere", () => {
  it("is in effect when no file was checked", () => {
    const enabled = enabledEverywhere({ ruleIds: ["hone/a"], checked: [] });

    expect(enabled).toBe("in-effect");
  });

  it("is in effect when every rule is configured in some checked file", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const enabled = enabledEverywhere({
      ruleIds: ["hone/a"],
      checked: [
        { ...absentIn, file: file.value },
        { ...offIn, file: file.value },
      ],
    });

    expect(enabled).toBe("in-effect");
  });

  it("is not in effect when a rule is configured in no checked file", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const enabled = enabledEverywhere({
      ruleIds: ["hone/a"],
      checked: [{ ...absentIn, file: file.value }],
    });

    expect(enabled).toBe("not-in-effect");
  });
});

describe("allOffIn", () => {
  it("is in effect when every rule is off in the file", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const allOff = allOffIn({
      checked: { ...offIn, file: file.value },
      ruleIds: ["hone/a"],
    });

    expect(allOff).toBe("in-effect");
  });

  it("is not in effect when a rule is enforced in the file", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const allOff = allOffIn({
      checked: { ...enforcedIn, file: file.value },
      ruleIds: ["hone/a"],
    });

    expect(allOff).toBe("not-in-effect");
  });

  it("is in effect when no rule is asked about", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const allOff = allOffIn({ checked: { ...enforcedIn, file: file.value }, ruleIds: [] });

    expect(allOff).toBe("in-effect");
  });
});

describe("mapCheckedFileToSetting", () => {
  it.each<{
    readonly named: string;
    readonly states: CheckedFile["states"];
    readonly setting: RuleSetting;
  }>([
    { named: "turned off", states: offIn.states, setting: "off" },
    { named: "enforced", states: enforcedIn.states, setting: "on" },
    { named: "only a warning", states: warnedIn.states, setting: "on" },
    { named: "absent from the configuration", states: absentIn.states, setting: "unconfigured" },
    { named: "not asked about", states: [], setting: "unconfigured" },
  ])("names a rule $named as $setting", ({ states, setting }) => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const mapped = mapCheckedFileToSetting({
      checked: { states, file: file.value },
      ruleId: "hone/a",
    });

    expect(mapped).toBe(setting);
  });
});

describe("ignoreExceptionsOf", () => {
  it("gives an ignore exception for each target, naming its check when it has one", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const ignoreExceptions = ignoreExceptionsOf({
      targets: [NAMED, UNNAMED],
      file: filePath.value,
    });

    expect(ignoreExceptions).toEqual([
      { kind: "ignore", clause: CLAUSE, file: "src/a.ts", check: "untyped-value#explicit-any" },
      { kind: "ignore", clause: CLAUSE, file: "src/a.ts" },
    ]);
  });
});

describe("overrideExceptionsOf", () => {
  it("gives a config override for a target the file weakens and nothing holds", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [NAMED],
      checked: { ...offIn, file: file.value },
      holding: () => "does-not-hold",
    });

    expect(overrideExceptions).toEqual([
      {
        kind: "config-override",
        clause: CLAUSE,
        file: "src/a.ts",
        check: "untyped-value#explicit-any",
      },
    ]);
  });

  it("gives a config override for a rule that is only a warning", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [UNNAMED],
      checked: { ...warnedIn, file: file.value },
      holding: () => "does-not-hold",
    });

    expect(overrideExceptions).toEqual([
      { kind: "config-override", clause: CLAUSE, file: "src/a.ts" },
    ]);
  });

  it("gives none for a target the file enforces", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [NAMED],
      checked: { ...enforcedIn, file: file.value },
      holding: () => "does-not-hold",
    });

    expect(overrideExceptions).toEqual([]);
  });

  it("gives none for a weakened target something holds", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [NAMED],
      checked: { ...offIn, file: file.value },
      holding: () => "holds",
    });

    expect(overrideExceptions).toEqual([]);
  });
});
