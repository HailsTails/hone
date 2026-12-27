import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../rule-set/create-edition.ts";
import { DEFAULT_CONVENTIONS, mapEditionToConventions } from "./conventions.ts";

describe("DEFAULT_CONVENTIONS", () => {
  it("holds no generated folders and no layers, counts .test and .spec files as tests, names no fixture folder, chooses no casing and holds no vendored folder", () => {
    expect(DEFAULT_CONVENTIONS).toEqual({
      generated: [],
      layers: [],
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: [],
      casing: [],
      vendored: [],
    });
  });
});

it("keeps earlier convention readers when another starts later", () => {
  const first = createEdition("1");
  const second = createEdition("2");
  assert(first.outcome === "ok");
  assert(second.outcome === "ok");

  const keys = mapEditionToConventions({
    edition: first.value,
    conventions: ["generated", { key: "layers", from: second.value }],
  });

  expect(keys).toEqual(["generated"]);
});
