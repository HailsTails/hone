import { assert, describe, expect, it } from "vitest";

import type { UnjudgedRecord } from "../../../domain/records/answering/answering.ts";
import type { PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapUnjudgedToLines } from "./unjudged-lines.ts";

const CAST_LOCATION = {
  kind: "authorised-location",
  symptom: { ruleSet: "hone", name: "claimed-type" },
  reach: {
    reaches: "one-check",
    check: { name: "cast-expressions", symptom: { ruleSet: "hone", name: "claimed-type" } },
  },
  holding: {
    held: "carried",
    binding: {},
    entry: { kind: "authorised-location" },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<Extract<PlacedRecord["record"], { kind: "authorised-location" }>, "file">;

describe("mapUnjudgedToLines", () => {
  it("groups the unjudged records by the address they answer, then by cause, counting those unjudged for the base and naming each other record's place", () => {
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/claimed-type.json",
        "src/adapters/stripe-webhook.ts",
        "hone-records/ui/debt/inline-script.json",
        "src/page.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, webhookFile, debtFile, pageFile] = paths.value;
    const ui = createRuleSetName("ui");
    assert(ui.outcome === "ok");
    const createCastLocation = (request: { readonly index: number }): PlacedRecord => ({
      place: { file: authorisedFile, index: request.index },
      record: { ...CAST_LOCATION, file: webhookFile },
    });
    const scriptDebt: PlacedRecord = {
      place: { file: debtFile, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: { name: ui.value }, name: "inline-script" },
        reach: { reaches: "whole-symptom" },
        file: pageFile,
        holding: {
          held: "carried",
          entry: { kind: "file-carve-out" },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-entry-unmapped" },
        },
      },
    };
    const unjudged: readonly UnjudgedRecord[] = [
      { placed: createCastLocation({ index: 0 }), cause: "base-not-measured" },
      { placed: scriptDebt, cause: "base-entry-unmapped" },
      { placed: createCastLocation({ index: 1 }), cause: "file-not-measured" },
      { placed: createCastLocation({ index: 1 }), cause: "base-not-measured" },
    ];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([
      "claimed-type#cast-expressions base-not-measured: 2 carried records",
      "claimed-type#cast-expressions file-not-measured: hone-records/authorised-locations/claimed-type.json records[1]",
      "ui/inline-script base-entry-unmapped: hone-records/ui/debt/inline-script.json records[3]",
    ]);
  });

  it("gives no lines when nothing is unjudged", () => {
    const unjudged: readonly UnjudgedRecord[] = [];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([]);
  });
});
