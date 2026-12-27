import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../rule-set/create-edition.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { bindCheck, listReportedSpecifics } from "./check-binding.ts";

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
      settingValues: {},
      edition: edition.value,
    });

    expect(binding).toStrictEqual({
      address: "positional-parameters#parameter-count",
      ruleSet: "hone",
      engine: "oxlint",
      anchor: { kind: "file" },
      pieceRoot: "/install/parameter-count",
      settings: { rule: "eslint/max-params" },
      settingValues: {},
      edition: "1",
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
      settingValues: {},
      edition: edition.value,
    });

    expect(binding).toStrictEqual({
      address: "inner-layer-imports-outer#layer-order",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/layer-order",
      settings: {},
      conventions: ["layers"],
      settingValues: {},
      edition: "1",
    });
  });

  it("carries the options each folder's casing gives Hone's own file name check", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "name-off-its-casing#filename-case",
      ruleSet: "hone",
      engine: "oxlint",
      anchor: { kind: "file" },
      pieceRoot: "/install/filename-case",
      settings: {},
      casing: [{ folders: ["."], files: ["snake_case"] }],
      settingValues: {},
      edition: edition.value,
    });

    expect(binding).toStrictEqual({
      address: "name-off-its-casing#filename-case",
      ruleSet: "hone",
      engine: "oxlint",
      anchor: { kind: "file" },
      pieceRoot: "/install/filename-case",
      settings: {},
      settingValues: {},
      edition: "1",
      checkOptions: { kind: "piece" },
      folderOptions: [
        { folder: ".", checkOptions: { kind: "filename-case", casings: ["snake_case"] } },
      ],
    });
  });

  it("gives a team's check at the same address no folder options", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "name-off-its-casing#filename-case",
      ruleSet: { name: team.value },
      engine: "eslint",
      anchor: { kind: "file" },
      pieceRoot: "/repo/filename-case",
      settings: {},
      casing: [{ folders: ["."], files: ["snake_case"] }],
      settingValues: {},
      edition: edition.value,
    });

    expect(binding).not.toHaveProperty("folderOptions");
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
      settingValues: {},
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
      settingValues: {},
      edition: edition.value,
    });

    expect(binding).toStrictEqual({
      address: "export-from-a-test#test-file-export",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/test-file-export",
      settings: {},
      scope: "tests",
      settingValues: {},
      edition: "1",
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
      settingValues: {},
      edition: edition.value,
    });

    expect(binding).not.toHaveProperty("scope");
  });

  it("carries the edition from which a piece's findings report each specific", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");

    const binding = bindCheck({
      address: "claimed-type#unlisted-cast-site",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/unlisted-cast-site",
      settings: {},
      findingSpecificsFrom: { "target-type": secondEdition.value },
      settingValues: {},
      edition: firstEdition.value,
    });

    expect(binding).toStrictEqual({
      address: "claimed-type#unlisted-cast-site",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/unlisted-cast-site",
      settings: {},
      findingSpecificsFrom: { "target-type": "2" },
      settingValues: {},
      edition: "1",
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
        settingValues: {},
        edition: edition.value,
      });

      expect(binding).not.toHaveProperty("findingSpecificsFrom");
    },
  );
});

describe("listReportedSpecifics", () => {
  it.each([
    { name: "not yet reached", edition: "1", listed: [] },
    { name: "reached exactly", edition: "2", listed: ["flagged-name"] },
    { name: "passed", edition: "3", listed: ["flagged-name"] },
  ] as const)(
    "lists a specific whose introducing edition is $name by the binding's edition",
    ({ edition, listed }) => {
      const boundEdition = createEdition(edition);
      assert(boundEdition.outcome === "ok");
      const introducingEdition = createEdition("2");
      assert(introducingEdition.outcome === "ok");
      const binding = {
        edition: boundEdition.value,
        findingSpecificsFrom: { "flagged-name": introducingEdition.value },
      };

      const specifics = listReportedSpecifics({ binding });

      expect(specifics).toEqual(listed);
    },
  );

  it("lists none for a binding that states no introducing editions", () => {
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const binding = { edition: edition.value };

    const specifics = listReportedSpecifics({ binding });

    expect(specifics).toEqual([]);
  });
});
