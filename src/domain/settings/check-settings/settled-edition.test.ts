import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../rule-set/create-edition.ts";
import { createSettledEdition, createUnpinnedEdition } from "./settled-edition.ts";

describe("createSettledEdition", () => {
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

    const settled = createSettledEdition({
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

    const settled = createSettledEdition({
      editions,
      pin: undefined,
      checkEditions: "latest",
    });

    expect(settled).toEqual({ outcome: "ok", value: "2" });
  });

  it.each([
    { checkEditions: "pinned", pin: "2", ran: "2" },
    { checkEditions: "latest", pin: "1", ran: "1" },
  ] as const)(
    "runs the pinned edition $pin over checkEditions $checkEditions",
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

      const settled = createSettledEdition({
        editions,
        pin,
        checkEditions,
      });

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

    const settled = createSettledEdition({
      editions,
      pin: "3",
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: { kind: "edition-undeclared", declared: ["1", "2"] },
    });
  });

  it("refuses an edition that is not text", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const editions = { declared: [first.value], default: first.value, latest: first.value };

    const settled = createSettledEdition({
      editions,
      pin: 2,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: { kind: "edition-undeclared", declared: ["1"] },
    });
  });
});

describe("createUnpinnedEdition", () => {
  it.each([
    { checkEditions: "pinned", ran: "1" },
    { checkEditions: "latest", ran: "2" },
  ] as const)("runs edition $ran for checkEditions $checkEditions", ({ checkEditions, ran }) => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const edition = createUnpinnedEdition({ editions, checkEditions });

    expect(edition).toBe(ran);
  });
});
