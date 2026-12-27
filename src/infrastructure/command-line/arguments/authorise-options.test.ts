import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { readAuthoriseRequest } from "./authorise-options.ts";
import { AUTHORISE_OPTIONS } from "./command-line.ts";

const FILE = "src/adapters/stripe-webhook.ts";

const FULL_VALUES: readonly (readonly [string, readonly string[]])[] = [
  [AUTHORISE_OPTIONS.answers.name, ["claimed-type#cast-expressions"]],
  [AUTHORISE_OPTIONS.file.name, [FILE]],
  [AUTHORISE_OPTIONS.case.name, ["gives-a-value-its-type"]],
  [AUTHORISE_OPTIONS.owes.name, ["declared-not-asserted"]],
  [AUTHORISE_OPTIONS.rootCause.name, ["a root cause"]],
  [AUTHORISE_OPTIONS.rootEvidence.name, ["a root evidence"]],
  [AUTHORISE_OPTIONS.readback.name, ["a readback"]],
  [AUTHORISE_OPTIONS.owner.name, ["capture 01a0b421"]],
  [AUTHORISE_OPTIONS.why.name, ["why one", "why two", "why three", "why four", "why five"]],
  [
    AUTHORISE_OPTIONS.because.name,
    ["because one", "because two", "because three", "because four", "because five"],
  ],
  [
    AUTHORISE_OPTIONS.evidence.name,
    ["evidence one", "evidence two", "evidence three", "evidence four", "evidence five"],
  ],
];

describe("the arguments of hone authorise, read as the record they write", () => {
  it("pairs each --why with the --because and --evidence given in the same position", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = readAuthoriseRequest({ values: new Map(FULL_VALUES) });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: file.value,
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
    const withoutAnything = readAuthoriseRequest({ values: new Map() });
    const withoutCase = readAuthoriseRequest({
      values: new Map([[AUTHORISE_OPTIONS.answers.name, ["claimed-type"]]]),
    });

    expect(withoutAnything).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: {
          kind: "option-required",
          subcommand: "authorise",
          option: AUTHORISE_OPTIONS.answers,
        },
      },
    });
    expect(withoutCase).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: {
          kind: "option-required",
          subcommand: "authorise",
          option: AUTHORISE_OPTIONS.case,
        },
      },
    });
  });

  it("refuses an option given more than once", () => {
    const repeated = readAuthoriseRequest({
      values: new Map([[AUTHORISE_OPTIONS.answers.name, ["claimed-type", "shorthand-name"]]]),
    });

    expect(repeated).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "option-repeated", option: AUTHORISE_OPTIONS.answers },
      },
    });
  });

  it("takes each single option once", () => {
    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.owner.name, ["a", "b"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "option-repeated", option: AUTHORISE_OPTIONS.owner },
      },
    });
  });

  it("reads the outside party a person names with --outside-party", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.outsideParty.name, ["zod"]]]),
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: file.value,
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
    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.outsideParty.name, ["zod", "uuid"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "option-repeated", option: AUTHORISE_OPTIONS.outsideParty },
      },
    });
  });

  it("reads the target type a person names with --target-type", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = readAuthoriseRequest({
      values: new Map([
        ...FULL_VALUES,
        [AUTHORISE_OPTIONS.targetType.name, ["ReadonlyArray<RowShape>"]],
      ]),
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: file.value,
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
    const parsed = readAuthoriseRequest({
      values: new Map([
        ...FULL_VALUES,
        [AUTHORISE_OPTIONS.targetType.name, ["RowShape", "OtherShape"]],
      ]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "option-repeated", option: AUTHORISE_OPTIONS.targetType },
      },
    });
  });

  it("reads the pattern a person names with --pattern", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.pattern.name, ["/^\\d+$/u"]]]),
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: file.value,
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
        pattern: "/^\\d+$/u",
      },
    });
  });

  it("takes --pattern once", () => {
    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.pattern.name, ["/a/", "/b/"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "option-repeated", option: AUTHORISE_OPTIONS.pattern },
      },
    });
  });

  it("reads each name a person gives with --flagged-name, in the order given", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.flaggedName.name, ["GIT_DIR", "PATH"]]]),
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: file.value,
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
        flaggedNames: ["GIT_DIR", "PATH"],
      },
    });
  });

  it("states no flagged names when no --flagged-name is given", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = readAuthoriseRequest({ values: new Map(FULL_VALUES) });

    expect(parsed).toStrictEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: "hone", name: "claimed-type#cast-expressions" },
        file: file.value,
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

  it("needs --why, --because and --evidence the same number of times, so each why is whole", () => {
    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.evidence.name, ["only one"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "whys-unpaired" },
      },
    });
  });

  it("refuses a --because or --evidence given without its --why, and never supplies the answer a person did not give", () => {
    const parsed = readAuthoriseRequest({
      values: new Map([
        ...FULL_VALUES,
        [
          AUTHORISE_OPTIONS.because.name,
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

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "whys-unpaired" },
      },
    });
  });

  it("needs --file to be one file inside the repository", () => {
    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.file.name, ["../outside.ts"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "file-invalid", given: "../outside.ts" },
      },
    });
  });

  it("reads a team's address as the team's rule set and the address within it", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = readAuthoriseRequest({
      values: new Map([
        ...FULL_VALUES,
        [AUTHORISE_OPTIONS.answers.name, ["acme/loop-keyword#loops"]],
      ]),
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        answers: { ruleSet: { name: "acme" }, name: "loop-keyword#loops" },
        file: file.value,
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
    const parsed = readAuthoriseRequest({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.answers.name, ["Acme/loop-keyword"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "answers-unowned", given: "Acme/loop-keyword" },
      },
    });
  });
});
