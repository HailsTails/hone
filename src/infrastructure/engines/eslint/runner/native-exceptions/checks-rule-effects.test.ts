import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import {
  type CheckedFile,
  enabledEverywhere,
  mapCheckedFileToSetting,
  type RuleSetting,
} from "./checks-rule-effects.ts";

const FILE = "src/a.ts";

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
