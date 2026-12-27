import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { createCheckBinding } from "./create-check-binding.ts";

describe("createCheckBinding", () => {
  it("binds a team check with default settings, its scope, its need for types, its specific editions and its default edition", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const request = {
      edition: firstEdition.value,
      check: "scratch-file#scratch-files",
      ruleSet: { name: acme.value },
      engine: "walker",
      piece: {
        anchor: { kind: "file" },
        pieceRoot: "/repo/tools/acme/piece",
        exceptions: "allowed",
        settings: { threshold: 3 },
        forms: { flagged: "scratch-file#scratch-files" },
        conventions: ["layers", { key: "generated", from: secondEdition.value }],
        scope: "tests",
        typeNeed: "needs-types",
        findingSpecificsFrom: { "target-type": secondEdition.value },
        declarations: {
          threshold: { declared: { default: 5 }, default: { kind: "value", value: 5 } },
          owners: {
            declared: { kind: "text-list", default: ["platform"] },
            default: { kind: "text-list", value: ["platform"] },
          },
        },
        editions: {
          declared: [firstEdition.value, secondEdition.value],
          default: firstEdition.value,
          latest: secondEdition.value,
        },
      },
    } as const;

    const binding = createCheckBinding(request);

    expect(binding).toEqual({
      address: "scratch-file#scratch-files",
      ruleSet: { name: "acme" },
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/repo/tools/acme/piece",
      settings: { threshold: 3 },
      forms: { flagged: "scratch-file#scratch-files" },
      conventions: ["layers"],
      scope: "tests",
      typeNeed: "needs-types",
      findingSpecificsFrom: { "target-type": "2" },
      settingValues: {
        threshold: { kind: "value", value: 5 },
        owners: { kind: "text-list", value: ["platform"] },
      },
      edition: "1",
    });
  });
});
