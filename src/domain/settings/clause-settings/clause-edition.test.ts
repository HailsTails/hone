import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { createEdition } from "../../rule-set/create-edition.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import type { CheckEditions } from "./check-editions.ts";
import { settledClauseEdition } from "./clause-edition.ts";

const ADDRESS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

describe("settledClauseEdition", () => {
  it("runs the default edition when pinned and not given one", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = settledClauseEdition({
      address: ADDRESS,
      editions,
      pin: undefined,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({ outcome: "ok", value: "1" });
  });

  it("runs the latest edition when the repository follows the latest", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = settledClauseEdition({
      address: ADDRESS,
      editions,
      pin: undefined,
      checkEditions: "latest",
    });

    expect(settled).toEqual({ outcome: "ok", value: "2" });
  });

  it.each<{ readonly checkEditions: CheckEditions; readonly pin: string; readonly ran: string }>([
    { checkEditions: "pinned", pin: "2", ran: "2" },
    { checkEditions: "latest", pin: "1", ran: "1" },
  ])(
    "runs the clause's own edition $pin over checkEditions $checkEditions",
    ({ checkEditions, pin, ran }) => {
      const first = createEdition("1");
      assert(first.outcome === "ok");
      const second = createEdition("2");
      assert(second.outcome === "ok");
      const editions = {
        declared: [first.value, second.value],
        default: first.value,
        latest: second.value,
      };

      const settled = settledClauseEdition({ address: ADDRESS, editions, pin, checkEditions });

      expect(settled).toEqual({ outcome: "ok", value: ran });
    },
  );

  it("refuses an edition the piece does not declare, naming those it does", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = settledClauseEdition({
      address: ADDRESS,
      editions,
      pin: "3",
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: 'clauseSettings for CD-27#test-body-logic: edition must be one of "1", "2"',
    });
  });

  it("refuses an edition that is not text", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const editions = { declared: [first.value], default: first.value, latest: first.value };

    const settled = settledClauseEdition({
      address: ADDRESS,
      editions,
      pin: 2,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: 'clauseSettings for CD-27#test-body-logic: edition must be one of "1"',
    });
  });
});
