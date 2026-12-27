import { assert, describe, expect, it } from "vitest";

import type { CatalogueFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { mapCatalogueFailureToFields } from "./catalogue-failure-fields.ts";

describe("mapCatalogueFailureToFields", () => {
  it.each<{
    readonly name: string;
    readonly failure: CatalogueFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "an absent catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        reason: { reason: "absent" },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript/symptoms.json:",
        "the symptom catalogue is missing from this install; reinstall @hailstails/hone",
      ],
    },
    {
      name: "a catalogue whose file cannot be read",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        reason: {
          reason: "unreadable",
          failure: {
            kind: "file-unreadable",
            path: "node_modules/@hailstails/hone/rules/typescript/symptoms/casts.json",
            detail: "EACCES",
          },
        },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        "file-unreadable",
        "node_modules/@hailstails/hone/rules/typescript/symptoms/casts.json",
        "EACCES",
      ],
    },
    {
      name: "a catalogue unreadable because its rule set needs an upgrade",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript",
        reason: {
          reason: "unreadable",
          failure: { kind: "rule-set-not-upgraded", path: "node_modules/@hailstails/hone" },
        },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript",
        "rule-set-not-upgraded",
        "node_modules/@hailstails/hone:",
        "this rule set is in the version 1 layout; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which rewrites it for this version, and commit what it writes",
      ],
    },
    {
      name: "a catalogue unreadable because an item holds its facts in its page",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript",
        reason: {
          reason: "unreadable",
          failure: {
            kind: "item-facts-in-page",
            path: "node_modules/@hailstails/hone/rules/typescript/symptoms/a.md",
          },
        },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript",
        "item-facts-in-page",
        "node_modules/@hailstails/hone/rules/typescript/symptoms/a.md:",
        "this item holds its facts in a fenced json block, the layout before 3.0; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which moves them into a .json file beside the page, and commit what it writes",
      ],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapCatalogueFailureToFields({
      failure,
      upgradeCommand:
        "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop",
    });

    expect(worded).toEqual(fields);
  });

  it("words symptom-unheld", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const failure: CatalogueFailure = {
      kind: "symptom-unheld",
      symptom: { ruleSet: { name: acme.value }, name: "console-output" },
    };

    const worded = mapCatalogueFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "symptom-unheld",
      "acme/console-output: the catalogue and the records disagree, since a check, sighting or record names this symptom and no catalogue holds it",
    ]);
  });
});
