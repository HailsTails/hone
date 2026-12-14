import { assert, describe, expect, it } from "vitest";

import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { createEdition } from "../../rule-set/create-edition.ts";
import type { CheckEditions } from "./check-editions.ts";
import { settledClauseEdition } from "./clause-edition.ts";

describe("settledClauseEdition", () => {
  it("runs the default edition when pinned and not given one", () => {
    const address = createClauseAddress("CD-27#test-body-logic");
    assert(address.outcome === "ok");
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
      address: address.value,
      editions,
      pin: undefined,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({ outcome: "ok", value: "1" });
  });

  it("runs the latest edition when the repository follows the latest", () => {
    const address = createClauseAddress("CD-27#test-body-logic");
    assert(address.outcome === "ok");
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
      address: address.value,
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
      const address = createClauseAddress("CD-27#test-body-logic");
      assert(address.outcome === "ok");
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
        address: address.value,
        editions,
        pin,
        checkEditions,
      });

      expect(settled).toEqual({ outcome: "ok", value: ran });
    },
  );

  it("refuses an edition the piece does not declare, naming those it does", () => {
    const address = createClauseAddress("CD-27#test-body-logic");
    assert(address.outcome === "ok");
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
      address: address.value,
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
    const address = createClauseAddress("CD-27#test-body-logic");
    assert(address.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const editions = { declared: [first.value], default: first.value, latest: first.value };

    const settled = settledClauseEdition({
      address: address.value,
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
