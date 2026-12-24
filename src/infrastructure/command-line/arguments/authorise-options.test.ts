import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { AUTHORISE_OPTIONS, authoriseRequestOf } from "./authorise-options.ts";

const FILE = "src/adapters/stripe-webhook.ts";

const FULL_VALUES: readonly (readonly [string, readonly string[]])[] = [
  [AUTHORISE_OPTIONS.answers, ["claimed-type#cast-expressions"]],
  [AUTHORISE_OPTIONS.file, [FILE]],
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
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = authoriseRequestOf({ values: new Map(FULL_VALUES) });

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
    const withoutAnything = authoriseRequestOf({ values: new Map() });
    const withoutCase = authoriseRequestOf({
      values: new Map([[AUTHORISE_OPTIONS.answers, ["claimed-type"]]]),
    });

    expect(withoutAnything).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--answers\b/u),
      },
    });
    expect(withoutCase).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--case\b/u),
      },
    });
  });

  it("words a missing option apart from a repeated one", () => {
    const missing = authoriseRequestOf({ values: new Map() });
    const repeated = authoriseRequestOf({
      values: new Map([[AUTHORISE_OPTIONS.answers, ["claimed-type", "shorthand-name"]]]),
    });
    assert(missing.outcome === "failed");
    assert(repeated.outcome === "failed");

    expect(missing.error.detail).not.toBe(repeated.error.detail);
  });

  it("takes each single option once", () => {
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.owner, ["a", "b"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--owner\b/u),
      },
    });
  });

  it("reads the outside party a person names with --outside-party", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.outsideParty, ["zod"]]]),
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
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.outsideParty, ["zod", "uuid"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--outside-party\b/u),
      },
    });
  });

  it("reads the target type a person names with --target-type", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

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
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.targetType, ["RowShape", "OtherShape"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--target-type\b/u),
      },
    });
  });

  it("reads the pattern a person names with --pattern", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.pattern, ["/^\\d+$/u"]]]),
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
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.pattern, ["/a/", "/b/"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--pattern\b/u),
      },
    });
  });

  it("reads each name a person gives with --flagged-name, in the order given", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.flaggedName, ["GIT_DIR", "PATH"]]]),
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

    const parsed = authoriseRequestOf({ values: new Map(FULL_VALUES) });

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
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.evidence, ["only one"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--why\b.*--because\b.*--evidence\b/u),
      },
    });
  });

  it("refuses a --because or --evidence given without its --why, and never supplies the answer a person did not give", () => {
    const parsed = authoriseRequestOf({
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

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--why\b.*--because\b.*--evidence\b/u),
      },
    });
  });

  it("needs --file to be a path inside the repository", () => {
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.file, ["../outside.ts"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--file\b.*"\.\.\/outside\.ts"/u),
      },
    });
  });

  it("reads a team's address as the team's rule set and the address within it", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.answers, ["acme/loop-keyword#loops"]]]),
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
    const parsed = authoriseRequestOf({
      values: new Map([...FULL_VALUES, [AUTHORISE_OPTIONS.answers, ["Acme/loop-keyword"]]]),
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(/^hone authorise\b.*--answers\b.*"Acme\/loop-keyword"/u),
      },
    });
  });
});
