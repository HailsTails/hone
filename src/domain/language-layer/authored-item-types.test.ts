import { expect, it } from "vitest";

import { RECORD_KIND_NAMES, SEEN_BY_KINDS, STANDINGS } from "./authored-item-types.ts";

it("lists the standings an authored item can hold", () => {
  expect(STANDINGS).toEqual(["accepted", "proposed"]);
});

it("lists the record kinds a catalogue can name", () => {
  expect(RECORD_KIND_NAMES).toEqual([
    "authorised-location",
    "deviation",
    "debt",
    "dependency-record",
  ]);
});

it("lists what can see a symptom", () => {
  expect(SEEN_BY_KINDS).toEqual(["syntax", "types", "graph", "app", "files", "history", "person"]);
});
