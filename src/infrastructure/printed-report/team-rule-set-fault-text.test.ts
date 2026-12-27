import { describe, expect, it } from "vitest";

import type { TeamRuleSetFault } from "../../domain/rule-set/team-rule-set-fault.ts";
import { mapTeamRuleSetFaultToText } from "./team-rule-set-fault-text.ts";

describe("mapTeamRuleSetFaultToText", () => {
  it.each<{ readonly fault: TeamRuleSetFault; readonly carried: RegExp }>([
    { fault: { kind: "name-refused", name: "Acme" }, carried: /\bAcme\b.*\bhone\b.*\bhone-$/u },
    {
      fault: { kind: "root-outside-repository", name: "acme", root: "../elsewhere" },
      carried: /\.\.\/elsewhere\b.*\bacme\b/u,
    },
    {
      fault: { kind: "root-unresolved", name: "acme", root: "tools/kit" },
      carried: /\btools\/kit\b.*\bacme\b/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapTeamRuleSetFaultToText({ fault });

    expect(text).toMatch(carried);
  });
});
