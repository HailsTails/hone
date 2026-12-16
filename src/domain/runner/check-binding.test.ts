import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../rule-set/create-edition.ts";
import { everyOk } from "../settings/every-ok.ts";
import { bindCheck } from "./check-binding.ts";

describe("bindCheck", () => {
  it("supplies Hone's own parameter-count options to the selected lint engine", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "positional-parameters#parameter-count",
      ruleSet: "hone",
      engine: "oxlint",
      anchor: { kind: "file" },
      pieceRoot: "/install/parameter-count",
      settings: { rule: "eslint/max-params" },
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).toEqual({
      address: "positional-parameters#parameter-count",
      ruleSet: "hone",
      engine: "oxlint",
      anchor: { kind: "file" },
      pieceRoot: "/install/parameter-count",
      settings: { rule: "eslint/max-params" },
      checkSettings: {},
      edition: edition.value,
      checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
    });
  });

  it("carries the conventions a piece reads", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "inner-layer-imports-outer#layer-order",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/layer-order",
      settings: {},
      conventions: ["layers"],
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).toEqual({
      address: "inner-layer-imports-outer#layer-order",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/layer-order",
      settings: {},
      conventions: ["layers"],
      checkSettings: {},
      edition: edition.value,
    });
  });

  it("hands a piece the parts of the run's vocabulary it reads", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "name-says-what-comes-back#name-ending",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/name-ending",
      settings: {},
      vocabularyRead: {
        vocabulary: { nameEndings: [{ word: "Of", notEndingIn: [] }] },
        parts: ["nameEndings"],
      },
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).toEqual({
      address: "name-says-what-comes-back#name-ending",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/name-ending",
      settings: {},
      vocabulary: { nameEndings: [{ word: "Of", notEndingIn: [] }] },
      checkSettings: {},
      edition: edition.value,
    });
  });

  it("builds a lint engine's name-ending options from the vocabulary it hands the piece", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "name-off-the-vocabulary#name-ending",
      ruleSet: "hone",
      engine: "eslint",
      anchor: { kind: "file" },
      pieceRoot: "/install/name-ending",
      settings: {},
      vocabularyRead: {
        vocabulary: { nameEndings: [{ word: "Of", notEndingIn: [] }] },
        parts: ["nameEndings"],
      },
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).toEqual({
      address: "name-off-the-vocabulary#name-ending",
      ruleSet: "hone",
      engine: "eslint",
      anchor: { kind: "file" },
      pieceRoot: "/install/name-ending",
      settings: {},
      vocabulary: { nameEndings: [{ word: "Of", notEndingIn: [] }] },
      checkSettings: {},
      edition: edition.value,
      checkOptions: { kind: "name-endings", endings: [{ word: "Of", notEndingIn: [] }] },
    });
  });

  it("leaves the vocabulary out of the binding of a piece that reads none of it", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "loop-keyword#loops",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/loops",
      settings: {},
      vocabularyRead: {
        vocabulary: { nameEndings: [{ word: "Of", notEndingIn: [] }] },
        parts: [],
      },
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).toEqual({
      address: "loop-keyword#loops",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/loops",
      settings: {},
      checkSettings: {},
      edition: edition.value,
    });
  });

  it("leaves conventions out of the binding of a piece that reads none", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "loop-keyword#loops",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/loops",
      settings: {},
      conventions: [],
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).not.toHaveProperty("conventions");
  });

  it("carries the scope a piece declares", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "export-from-a-test#test-file-export",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/test-file-export",
      settings: {},
      scope: "tests",
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).toEqual({
      address: "export-from-a-test#test-file-export",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/test-file-export",
      settings: {},
      scope: "tests",
      checkSettings: {},
      edition: edition.value,
    });
  });

  it("leaves scope out of the binding of a piece that declares none", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "loop-keyword#loops",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/loops",
      settings: {},
      scope: undefined,
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).not.toHaveProperty("scope");
  });

  it("carries the edition from which a piece's findings report each specific", () => {
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition] = editions.value;

    const binding = bindCheck({
      address: "claimed-type#unlisted-cast-site",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/unlisted-cast-site",
      settings: {},
      findingSpecificsFrom: { "target-type": secondEdition },
      checkSettings: {},
      edition: firstEdition,
    });

    expect(binding).toEqual({
      address: "claimed-type#unlisted-cast-site",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/unlisted-cast-site",
      settings: {},
      findingSpecificsFrom: { "target-type": secondEdition },
      checkSettings: {},
      edition: firstEdition,
    });
  });

  it.each([
    { name: "none", findingSpecificsFrom: undefined },
    { name: "an empty set", findingSpecificsFrom: {} },
  ])(
    "leaves the specific editions out of the binding of a piece that declares $name",
    ({ findingSpecificsFrom }) => {
      const edition = createEdition("1");
      assert(edition.outcome === "ok");

      const binding = bindCheck({
        address: "loop-keyword#loops",
        ruleSet: "hone",
        engine: "walker",
        anchor: { kind: "file" },
        pieceRoot: "/install/loops",
        settings: {},
        findingSpecificsFrom,
        checkSettings: {},
        edition: edition.value,
      });

      expect(binding).not.toHaveProperty("findingSpecificsFrom");
    },
  );
});
