import { assert, describe, expect, it } from "vitest";

import { createEdition } from "./create-edition.ts";
import { mapEditionsToOrderBreaks, mapEditionToReach, isEdition } from "./edition-reach.ts";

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

describe("mapEditionsToOrderBreaks", () => {
  it("finds no break in a single edition", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");

    const breaks = mapEditionsToOrderBreaks({ editions: [one.value] });

    expect(breaks).toEqual([]);
  });

  it("finds no break in numerically ascending editions", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");
    const two = createEdition("2");
    assert(two.outcome === "ok");
    const ten = createEdition("10");
    assert(ten.outcome === "ok");

    const breaks = mapEditionsToOrderBreaks({ editions: [one.value, two.value, ten.value] });

    expect(breaks).toEqual([]);
  });

  it("names the edition a descending one follows", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");
    const two = createEdition("2");
    assert(two.outcome === "ok");

    const breaks = mapEditionsToOrderBreaks({ editions: [two.value, one.value] });

    expect(breaks).toEqual([{ index: 1, previous: "2" }]);
  });

  it("names the edition a repeated one follows", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");

    const breaks = mapEditionsToOrderBreaks({ editions: [one.value, one.value] });

    expect(breaks).toEqual([{ index: 1, previous: "1" }]);
  });

  it("orders editions as numbers, not as text", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");
    const two = createEdition("2");
    assert(two.outcome === "ok");
    const ten = createEdition("10");
    assert(ten.outcome === "ok");

    const breaks = mapEditionsToOrderBreaks({ editions: [one.value, ten.value, two.value] });

    expect(breaks).toEqual([{ index: 2, previous: "10" }]);
  });

  it("names each break once, against its own neighbour", () => {
    const one = createEdition("1");
    assert(one.outcome === "ok");
    const two = createEdition("2");
    assert(two.outcome === "ok");
    const three = createEdition("3");
    assert(three.outcome === "ok");

    const breaks = mapEditionsToOrderBreaks({
      editions: [three.value, one.value, two.value, two.value],
    });

    expect(breaks).toEqual([
      { index: 1, previous: "3" },
      { index: 3, previous: "2" },
    ]);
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
