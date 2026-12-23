import { describe, expect, it } from "vitest";

import { findNamesListedTwice, listRepeats } from "./catalogue-fault.ts";

describe("listRepeats", () => {
  it("gives each entry whose key an earlier entry has, in order", () => {
    const entries = [
      { key: "a", place: "first" },
      { key: "b", place: "second" },
      { key: "b", place: "third" },
      { key: "a", place: "fourth" },
    ];

    const repeats = listRepeats({ entries, mapEntryToKey: ({ key }) => key });

    expect(repeats).toEqual([
      { key: "b", place: "third" },
      { key: "a", place: "fourth" },
    ]);
  });
});

describe("findNamesListedTwice", () => {
  it("faults each name its listing already holds", () => {
    const names = ["guard-first", "fail-fast", "guard-first"];

    const faults = findNamesListedTwice({ listing: "rules", names });

    expect(faults).toEqual([{ kind: "name-listed-twice", listing: "rules", name: "guard-first" }]);
  });
});
