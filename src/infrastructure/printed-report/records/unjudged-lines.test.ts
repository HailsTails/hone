import { assert, describe, expect, it } from "vitest";

import type { UnjudgedRecord } from "../../../domain/records/answering/answering.ts";
import type { Debt, PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapUnjudgedToLines } from "./unjudged-lines.ts";

describe("mapUnjudgedToLines", () => {
  it("groups the unjudged records by the address they answer, then by cause, counting those unjudged for the base and naming each other record's place", () => {
    const paths = everyOk({
      entries: [
        "hone-records/debt/claimed-type.json",
        "src/adapters/stripe-webhook.ts",
        "hone-records/ui/debt/inline-script.json",
        "src/page.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [castFile, webhookFile, debtFile, pageFile] = paths.value;
    const ui = createRuleSetName("ui");
    assert(ui.outcome === "ok");
    const createCarriedHolding = (request: {
      readonly cause: UnjudgedRecord["cause"];
    }): Debt["holding"] => ({
      held: "carried",
      entry: { kind: "file-carve-out" },
      lacks: [],
      standing: { judgement: "unjudged", cause: request.cause },
    });
    const castDebt: PlacedRecord["record"] = {
      kind: "debt",
      symptom: { ruleSet: "hone", name: "claimed-type" },
      reach: {
        reaches: "one-check",
        check: { name: "cast-expressions", symptom: { ruleSet: "hone", name: "claimed-type" } },
      },
      holding: createCarriedHolding({ cause: "base-not-measured" }),
      file: webhookFile,
    };
    const scriptDebt: PlacedRecord = {
      place: { file: debtFile, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: { name: ui.value }, name: "inline-script" },
        reach: { reaches: "whole-symptom" },
        file: pageFile,
        holding: createCarriedHolding({ cause: "base-entry-unmapped" }),
      },
    };
    const unjudged: readonly UnjudgedRecord[] = [
      {
        placed: { place: { file: castFile, index: 0 }, record: castDebt },
        cause: "base-not-measured",
      },
      { placed: scriptDebt, cause: "base-entry-unmapped" },
      {
        placed: { place: { file: castFile, index: 1 }, record: castDebt },
        cause: "file-not-measured",
      },
      {
        placed: { place: { file: castFile, index: 1 }, record: castDebt },
        cause: "base-not-measured",
      },
    ];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([
      expect.stringMatching(/^claimed-type#cast-expressions base-not-measured: 2 [a-z ]*s$/u),
      "claimed-type#cast-expressions file-not-measured: hone-records/debt/claimed-type.json records[1]",
      "ui/inline-script base-entry-unmapped: hone-records/ui/debt/inline-script.json records[3]",
    ]);
  });

  it("names the place of each record whose check did not run", () => {
    const paths = everyOk({
      entries: ["hone-records/debt/claimed-type.json", "src/adapters/stripe-webhook.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [castFile, webhookFile] = paths.value;
    const record: PlacedRecord["record"] = {
      kind: "debt",
      symptom: { ruleSet: "hone", name: "claimed-type" },
      reach: { reaches: "whole-symptom" },
      holding: { held: "stated" },
      file: webhookFile,
    };
    const unjudged: readonly UnjudgedRecord[] = [
      { placed: { place: { file: castFile, index: 4 }, record }, cause: "check-not-run" },
      { placed: { place: { file: castFile, index: 7 }, record }, cause: "check-not-run" },
    ];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([
      "claimed-type check-not-run: hone-records/debt/claimed-type.json records[4]",
      "claimed-type check-not-run: hone-records/debt/claimed-type.json records[7]",
    ]);
  });

  it("gives no lines when nothing is unjudged", () => {
    const unjudged: readonly UnjudgedRecord[] = [];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([]);
  });
});
