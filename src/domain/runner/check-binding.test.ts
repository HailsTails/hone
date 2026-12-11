import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../rule-set/create-edition.ts";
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

    expect(binding).toMatchObject({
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

    expect(binding).toMatchObject({ conventions: ["layers"] });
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

    expect(binding).toMatchObject({ scope: "tests" });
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
});
