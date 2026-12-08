import { assert, describe, expect, it } from "vitest";

import { createEdition } from "./create-edition.ts";
import { mapEditionsToOrder, mapEditionToReach, isEdition } from "./edition-reach.ts";

describe("mapEditionToReach", () => {
  it.each([
    { ran: "1", introducedIn: "1", reach: "reached" },
    { ran: "2", introducedIn: "1", reach: "reached" },
    { ran: "10", introducedIn: "2", reach: "reached" },
    { ran: "1", introducedIn: "2", reach: "not-reached" },
    { ran: "2", introducedIn: "10", reach: "not-reached" },
  ] as const)(
    "edition $ran against one written as introduced in $introducedIn is $reach",
    ({ ran, introducedIn, reach }) => {
      const edition = createEdition(ran);
      assert(edition.outcome === "ok");

      const reached = mapEditionToReach({ edition: edition.value, introducedIn });

      expect(reached).toBe(reach);
    },
  );

  it("measures against an edition introduced in a read edition", () => {
    const ran = createEdition("10");
    assert(ran.outcome === "ok");
    const introducedIn = createEdition("2");
    assert(introducedIn.outcome === "ok");

    const reached = mapEditionToReach({ edition: ran.value, introducedIn: introducedIn.value });

    expect(reached).toBe("reached");
  });
});

describe("mapEditionsToOrder", () => {
  it("is ascending for a single edition", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");

    const order = mapEditionsToOrder({ editions: [one.value] });

    expect(order).toBe("ascending");
  });

  it("is ascending for numerically ascending editions", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");
    const two = createEdition("2");
    assert(two.outcome === "ok");
    const ten = createEdition("10");
    assert(ten.outcome === "ok");

    const order = mapEditionsToOrder({ editions: [one.value, two.value, ten.value] });

    expect(order).toBe("ascending");
  });

  it("is unordered for descending editions", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");
    const two = createEdition("2");
    assert(two.outcome === "ok");

    const order = mapEditionsToOrder({ editions: [two.value, one.value] });

    expect(order).toBe("unordered");
  });

  it("is unordered for a repeated edition", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");

    const order = mapEditionsToOrder({ editions: [one.value, one.value] });

    expect(order).toBe("unordered");
  });

  it("is unordered for editions ordered as text but not as numbers", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");
    const two = createEdition("2");
    assert(two.outcome === "ok");
    const ten = createEdition("10");
    assert(ten.outcome === "ok");

    const order = mapEditionsToOrder({ editions: [one.value, ten.value, two.value] });

    expect(order).toBe("unordered");
  });
});

describe("isEdition", () => {
  it.each(["1", "2", "10"])("narrows %j to an edition", (text) => {
    const narrowed = isEdition(text);

    expect(narrowed).toBe(true);
  });

  it.each(["", "0", "01", "1.0", "v2", "latest"])("refuses %j", (text) => {
    const narrowed = isEdition(text);

    expect(narrowed).toBe(false);
  });
});
