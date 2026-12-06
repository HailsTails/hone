import { assert, describe, expect, it } from "vitest";

import type { CheckAddress } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { UnjudgedRecord } from "../../../domain/records/answering/answering.ts";
import type { PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapUnjudgedToLines } from "./unjudged-lines.ts";

const CLAIMED_TYPE_JSON = "hone-records/authorised-locations/claimed-type.json";

const INLINE_SCRIPT_JSON = "hone-records/ui/debt/inline-script.json";

const STRIPE_WEBHOOK_TS = "src/adapters/stripe-webhook.ts";

const PAGE_TS = "src/page.ts";

describe("mapUnjudgedToLines", () => {
  it("groups the unjudged records by the address they answer, then by cause, counting those unjudged for the base and naming each other record's place", () => {
    const paths = everyOk({
      entries: [CLAIMED_TYPE_JSON, INLINE_SCRIPT_JSON, STRIPE_WEBHOOK_TS, PAGE_TS] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, debtFile, stripeWebhookTs, pageTs] = paths.value;

    const castCheck: CheckAddress = {
      name: "cast-expressions",
      symptom: { ruleSet: "hone", name: "claimed-type" },
    };
    const castLocation = (request: { readonly index: number }): PlacedRecord => ({
      place: { file: authorisedFile, index: request.index },
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: castCheck },
        file: stripeWebhookTs,
        holding: {
          held: "carried",
          binding: {},
          entry: { kind: "authorised-location" },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
    const scriptDebt: PlacedRecord = {
      place: { file: debtFile, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: { name: ruleSetNameOf("ui") }, name: "inline-script" },
        reach: { reaches: "whole-symptom" },
        file: pageTs,
        holding: {
          held: "carried",
          entry: { kind: "file-carve-out" },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-entry-unmapped" },
        },
      },
    };
    const unjudged: readonly UnjudgedRecord[] = [
      { placed: castLocation({ index: 0 }), cause: "base-not-measured" },
      { placed: scriptDebt, cause: "base-entry-unmapped" },
      { placed: castLocation({ index: 1 }), cause: "file-not-measured" },
      { placed: castLocation({ index: 1 }), cause: "base-not-measured" },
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
