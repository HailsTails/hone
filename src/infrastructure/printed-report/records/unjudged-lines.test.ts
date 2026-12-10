import { assert, describe, expect, it } from "vitest";

import type { CheckAddress } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { UnjudgedRecord } from "../../../domain/records/answering/answering.ts";
import type { PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapUnjudgedToLines } from "./unjudged-lines.ts";

describe("mapUnjudgedToLines", () => {
  it("counts the records unjudged for the base under the address they answer and the cause", () => {
    const castCheck: CheckAddress = {
      name: "cast-expressions",
      symptom: { ruleSet: "hone", name: "claimed-type" },
    };
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/claimed-type.json",
        "src/adapters/stripe-webhook.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, webhookFile] = paths.value;
    const castLocation = (request: { readonly index: number }): PlacedRecord => ({
      place: { file: authorisedFile, index: request.index },
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: castCheck },
        file: webhookFile,
        holding: {
          held: "carried",
          binding: {},
          entry: { kind: "authorised-location" },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
    const unjudged: readonly UnjudgedRecord[] = [
      { placed: castLocation({ index: 0 }), cause: "base-not-measured" },
      { placed: castLocation({ index: 1 }), cause: "base-not-measured" },
    ];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual(["claimed-type#cast-expressions base-not-measured: 2 carried records"]);
  });

  it("names the place of a record unjudged because its file was not measured", () => {
    const castCheck: CheckAddress = {
      name: "cast-expressions",
      symptom: { ruleSet: "hone", name: "claimed-type" },
    };
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/claimed-type.json",
        "src/adapters/stripe-webhook.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, webhookFile] = paths.value;
    const castLocation: PlacedRecord = {
      place: { file: authorisedFile, index: 1 },
      record: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: castCheck },
        file: webhookFile,
        holding: {
          held: "carried",
          binding: {},
          entry: { kind: "authorised-location" },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "file-not-measured" },
        },
      },
    };
    const unjudged: readonly UnjudgedRecord[] = [
      { placed: castLocation, cause: "file-not-measured" },
    ];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([
      "claimed-type#cast-expressions file-not-measured: hone-records/authorised-locations/claimed-type.json records[1]",
    ]);
  });

  it("names the place of a record unjudged because its base entry is unmapped, under its rule set", () => {
    const paths = everyOk({
      entries: ["hone-records/ui/debt/inline-script.json", "src/page.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, pageFile] = paths.value;
    const scriptDebt: PlacedRecord = {
      place: { file: debtFile, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: { name: ruleSetNameOf("ui") }, name: "inline-script" },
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
      { placed: scriptDebt, cause: "base-entry-unmapped" },
    ];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([
      "ui/inline-script base-entry-unmapped: hone-records/ui/debt/inline-script.json records[3]",
    ]);
  });

  it("gives no lines when nothing is unjudged", () => {
    const unjudged: readonly UnjudgedRecord[] = [];

    const lines = mapUnjudgedToLines({ unjudged });

    expect(lines).toEqual([]);
  });
});
