import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { AUTHORISE_OPTIONS, authoriseRequestOf } from "./authorise-options.ts";

const FULL_VALUES: readonly (readonly [string, readonly string[]])[] = [
  [AUTHORISE_OPTIONS.answers, ["claimed-type#cast-expressions"]],
  [AUTHORISE_OPTIONS.file, ["src/adapters/stripe-webhook.ts"]],
  [AUTHORISE_OPTIONS.case, ["gives-a-value-its-type"]],
  [AUTHORISE_OPTIONS.owes, ["declared-not-asserted"]],
  [AUTHORISE_OPTIONS.rootCause, ["a root cause"]],
  [AUTHORISE_OPTIONS.rootEvidence, ["a root evidence"]],
  [AUTHORISE_OPTIONS.readback, ["a readback"]],
  [AUTHORISE_OPTIONS.owner, ["capture 01a0b421"]],
  [AUTHORISE_OPTIONS.why, ["why one", "why two", "why three", "why four", "why five"]],
  [
    AUTHORISE_OPTIONS.because,
    ["because one", "because two", "because three", "because four", "because five"],
  ],
  [
    AUTHORISE_OPTIONS.evidence,
    ["evidence one", "evidence two", "evidence three", "evidence four", "evidence five"],
  ],
];

describe("the arguments of hone authorise, read as the record they write", () => {
  it("pairs each --why with the --because and --evidence given in the same position", () => {
    const stripeWebhookTs = createRepoPath("src/adapters/stripe-webhook.ts");
    assert(stripeWebhookTs.outcome === "ok");

    const authoriseRequest = authoriseRequestOf({ values: new Map(FULL_VALUES) });

    expect(authoriseRequest).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: stripeWebhookTs.value,
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whys: [
          { why: "why one", because: "because one", evidence: "evidence one" },
          { why: "why two", because: "because two", evidence: "evidence two" },
          { why: "why three", because: "because three", evidence: "evidence three" },
          { why: "why four", because: "because four", evidence: "evidence four" },
          { why: "why five", because: "because five", evidence: "evidence five" },
        ],
        rootCause: "a root cause",
        rootEvidence: "a root evidence",
        readback: "a readback",
        owner: "capture 01a0b421",
      },
    });
  });

  it("needs each option, naming the first it lacks", () => {
    const authoriseRequest = authoriseRequestOf({ values: new Map() });

    expect(authoriseRequest).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", detail: "hone authorise needs --answers" },
    });
    const request = authoriseRequestOf({
      values: new Map([[AUTHORISE_OPTIONS.answers, ["claimed-type"]]]),
    });

    expect(request).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", detail: "hone authorise needs --case" },
    });
  });

  it("takes each single option once", () => {
    const authoriseRequest = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.owner, ["a", "b"]]]),
    });

    expect(authoriseRequest).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", detail: "hone authorise takes --owner once" },
    });
  });

  it("reads the outside party a person names with --outside-party", () => {
    const stripeWebhookTs = createRepoPath("src/adapters/stripe-webhook.ts");
    assert(stripeWebhookTs.outcome === "ok");

    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.outsideParty, ["zod"]]]),
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: stripeWebhookTs.value,
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whys: [
          { why: "why one", because: "because one", evidence: "evidence one" },
          { why: "why two", because: "because two", evidence: "evidence two" },
          { why: "why three", because: "because three", evidence: "evidence three" },
          { why: "why four", because: "because four", evidence: "evidence four" },
          { why: "why five", because: "because five", evidence: "evidence five" },
        ],
        rootCause: "a root cause",
        rootEvidence: "a root evidence",
        readback: "a readback",
        owner: "capture 01a0b421",
        outsideParty: "zod",
      },
    });
  });

  it("takes --outside-party once", () => {
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.outsideParty, ["zod", "uuid"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", detail: "hone authorise takes --outside-party once" },
    });
  });

  it("reads the target type a person names with --target-type", () => {
    const stripeWebhookTs = createRepoPath("src/adapters/stripe-webhook.ts");
    assert(stripeWebhookTs.outcome === "ok");

    const parsed = authoriseRequestOf({
      values: new Map([
        ...FULL_VALUES,
        [AUTHORISE_OPTIONS.targetType, ["ReadonlyArray<RowShape>"]],
      ]),
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: stripeWebhookTs.value,
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whys: [
          { why: "why one", because: "because one", evidence: "evidence one" },
          { why: "why two", because: "because two", evidence: "evidence two" },
          { why: "why three", because: "because three", evidence: "evidence three" },
          { why: "why four", because: "because four", evidence: "evidence four" },
          { why: "why five", because: "because five", evidence: "evidence five" },
        ],
        rootCause: "a root cause",
        rootEvidence: "a root evidence",
        readback: "a readback",
        owner: "capture 01a0b421",
        targetType: "ReadonlyArray<RowShape>",
      },
    });
  });

  it("takes --target-type once", () => {
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.targetType, ["RowShape", "OtherShape"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", detail: "hone authorise takes --target-type once" },
    });
  });

  it("needs --why, --because and --evidence the same number of times, so each why is whole", () => {
    const authoriseRequest = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.evidence, ["only one"]]]),
    });

    expect(authoriseRequest).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail:
          "hone authorise needs --why, --because and --evidence the same number of times, one of each for every why",
      },
    });
  });

  it("refuses a --because or --evidence given without its --why, and never supplies the answer a person did not give", () => {
    const authoriseRequest = authoriseRequestOf({
      values: new Map([
        ...FULL_VALUES,
        [
          AUTHORISE_OPTIONS.because,
          [
            "because one",
            "because two",
            "because three",
            "because four",
            "because five",
            "because six",
          ],
        ],
      ]),
    });

    expect(authoriseRequest).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail:
          "hone authorise needs --why, --because and --evidence the same number of times, one of each for every why",
      },
    });
  });

  it("needs --file to be a path inside the repository", () => {
    const authoriseRequest = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.file, ["../outside.ts"]]]),
    });

    expect(authoriseRequest).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail:
          'hone authorise takes one file inside the repository, written relative to it, for --file, not "../outside.ts"',
      },
    });
  });

  it("reads a team's address as the team's rule set and the address within it", () => {
    const stripeWebhookTs = createRepoPath("src/adapters/stripe-webhook.ts");
    assert(stripeWebhookTs.outcome === "ok");

    const authoriseRequest = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.answers, ["acme/loop-keyword#loops"]]]),
    });

    expect(authoriseRequest).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: { name: "acme" }, name: "loop-keyword#loops" },
        file: stripeWebhookTs.value,
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whys: [
          { why: "why one", because: "because one", evidence: "evidence one" },
          { why: "why two", because: "because two", evidence: "evidence two" },
          { why: "why three", because: "because three", evidence: "evidence three" },
          { why: "why four", because: "because four", evidence: "evidence four" },
          { why: "why five", because: "because five", evidence: "evidence five" },
        ],
        rootCause: "a root cause",
        rootEvidence: "a root evidence",
        readback: "a readback",
        owner: "capture 01a0b421",
      },
    });
  });

  it("refuses an address whose rule set is not a rule set name", () => {
    const authoriseRequest = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.answers, ["Acme/loop-keyword"]]]),
    });

    expect(authoriseRequest).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail:
          'hone authorise takes a symptom or check address for --answers, after its rule set and a slash when a team\'s rule set holds it, not "Acme/loop-keyword"',
      },
    });
  });
});
