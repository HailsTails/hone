import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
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

const FILE = "src/a.ts";

const createNamed = (request: { readonly explicitAny: ClauseAddress }): RuleTarget => ({
  ruleId: "hone/a",
  clause: request.explicitAny,
  check: "untyped-value#explicit-any",
});

const createUnnamed = (request: { readonly explicitAny: ClauseAddress }): RuleTarget => ({
  ruleId: "hone/a",
  clause: request.explicitAny,
  check: undefined,
});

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
    const explicitAny = createClauseAddress("CD-1#explicit-any");
    assert(explicitAny.outcome === "ok");
    const named = createNamed({ explicitAny: explicitAny.value });
    const unnamed = createUnnamed({ explicitAny: explicitAny.value });
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const ignoreExceptions = ignoreExceptionsOf({
      targets: [named, unnamed],
      file: filePath.value,
    });

    expect(ignoreExceptions).toEqual([
      {
        kind: "ignore",
        clause: explicitAny.value,
        file: "src/a.ts",
        check: "untyped-value#explicit-any",
      },
      { kind: "ignore", clause: explicitAny.value, file: "src/a.ts" },
    ]);
  });
});

describe("overrideExceptionsOf", () => {
  it("gives a config override for a target the file weakens and nothing holds", () => {
    const explicitAny = createClauseAddress("CD-1#explicit-any");
    assert(explicitAny.outcome === "ok");
    const named = createNamed({ explicitAny: explicitAny.value });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [named],
      checked: { ...offIn, file: file.value },
      holding: () => "does-not-hold",
    });

    expect(overrideExceptions).toEqual([
      {
        kind: "config-override",
        clause: explicitAny.value,
        file: "src/a.ts",
        check: "untyped-value#explicit-any",
      },
    ]);
  });

  it("gives a config override for a rule that is only a warning", () => {
    const explicitAny = createClauseAddress("CD-1#explicit-any");
    assert(explicitAny.outcome === "ok");
    const unnamed = createUnnamed({ explicitAny: explicitAny.value });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [unnamed],
      checked: { ...warnedIn, file: file.value },
      holding: () => "does-not-hold",
    });

    expect(overrideExceptions).toEqual([
      { kind: "config-override", clause: explicitAny.value, file: "src/a.ts" },
    ]);
  });

  it("gives none for a target the file enforces", () => {
    const explicitAny = createClauseAddress("CD-1#explicit-any");
    assert(explicitAny.outcome === "ok");
    const named = createNamed({ explicitAny: explicitAny.value });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [named],
      checked: { ...enforcedIn, file: file.value },
      holding: () => "does-not-hold",
    });

    expect(overrideExceptions).toEqual([]);
  });

  it("gives none for a weakened target something holds", () => {
    const explicitAny = createClauseAddress("CD-1#explicit-any");
    assert(explicitAny.outcome === "ok");
    const named = createNamed({ explicitAny: explicitAny.value });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const overrideExceptions = overrideExceptionsOf({
      targets: [named],
      checked: { ...offIn, file: file.value },
      holding: () => "holds",
    });

    expect(overrideExceptions).toEqual([]);
  });
});
