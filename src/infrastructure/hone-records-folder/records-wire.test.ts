import { assert, describe, expect, it } from "vitest";

import type { WhyChain } from "../../domain/records/why-chain.ts";
import {
  carriedAuthorisedLocationWireSchema,
  carriedFormSchema,
  debtWireSchema,
  recordsDocumentSchema,
  statedAuthorisedLocationWireSchema,
} from "./records-wire.ts";

const CAUSAL_WHY_CHAIN: WhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootEvidence:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

describe("the version 2 records forms", () => {
  it("reads a records document of version 2", () => {
    const parsed = recordsDocumentSchema.safeParse({
      version: 2,
      records: [{ answers: "claimed-type" }],
    });

    expect(parsed).toEqual({
      success: true,
      data: { version: 2, records: [{ answers: "claimed-type" }] },
    });
  });

  it("refuses a records document with a key beside version and records", () => {
    const parsed = recordsDocumentSchema.safeParse({ version: 2, records: [], exceptions: [] });

    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert.isDefined(issue);
    assert(issue.code === "unrecognized_keys");

    expect(parsed.error.issues).toHaveLength(1);
    expect(issue.keys).toEqual(["exceptions"]);
  });

  it("refuses a debt record with an explicitly undefined note", () => {
    const entry = { answers: "claimed-type", file: "src/a.ts", note: undefined };

    const parsed = debtWireSchema.safeParse(entry);

    expect(parsed.success).toBe(false);
  });

  it("refuses a record with a key its kind does not state, such as a kind key the folder already gives", () => {
    const parsed = debtWireSchema.safeParse({
      kind: "debt",
      answers: "claimed-type",
      file: "src/a.ts",
    });

    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert.isDefined(issue);
    assert(issue.code === "unrecognized_keys");

    expect(parsed.error.issues).toHaveLength(1);
    expect(issue.keys).toEqual(["kind"]);
  });

  it("refuses a debt record that names its address symptom, pointing at answers", () => {
    const parsed = debtWireSchema.safeParse({
      symptom: "claimed-type#cast-expressions",
      file: "src/a.ts",
    });

    assert(!parsed.success);
    const [missingAddress, issue] = parsed.error.issues;
    assert.isDefined(missingAddress);
    assert.isDefined(issue);
    assert(issue.code === "unrecognized_keys");

    expect(parsed.error.issues).toHaveLength(2);
    expect(missingAddress.path).toEqual(["answers"]);
    expect(issue.keys).toEqual(["symptom"]);
    expect(issue.message).toBe("`symptom` is `answers` in version 2");
  });

  it("refuses a stated authorised location that names its address symptom, pointing at answers", () => {
    const parsed = statedAuthorisedLocationWireSchema.safeParse({
      symptom: "claimed-type#cast-expressions",
      file: "src/a.ts",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whyChain: CAUSAL_WHY_CHAIN,
    });

    assert(!parsed.success);
    const [missingAddress, issue] = parsed.error.issues;
    assert.isDefined(missingAddress);
    assert.isDefined(issue);
    assert(issue.code === "unrecognized_keys");

    expect(parsed.error.issues).toHaveLength(2);
    expect(missingAddress.path).toEqual(["answers"]);
    expect(issue.keys).toEqual(["symptom"]);
    expect(issue.message).toBe("`symptom` is `answers` in version 2");
  });

  it("refuses a carried authorised location that names its address symptom, pointing at answers", () => {
    const parsed = carriedAuthorisedLocationWireSchema.safeParse({
      symptom: "claimed-type#cast-expressions",
      file: "src/a.ts",
      carried: { kind: "authorised-location" },
    });

    assert(!parsed.success);
    const [missingAddress, issue] = parsed.error.issues;
    assert.isDefined(missingAddress);
    assert.isDefined(issue);
    assert(issue.code === "unrecognized_keys");

    expect(parsed.error.issues).toHaveLength(2);
    expect(missingAddress.path).toEqual(["answers"]);
    expect(issue.keys).toEqual(["symptom"]);
    expect(issue.message).toBe("`symptom` is `answers` in version 2");
  });

  it("refuses a site that is not a repository path", () => {
    const parsed = debtWireSchema.safeParse({ answers: "claimed-type", file: "../outside.ts" });

    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert.isDefined(issue);

    expect(parsed.error.issues).toHaveLength(1);
    expect(issue.path).toEqual(["file"]);
  });

  it("reads a symptom alone as a record reaching the whole symptom", () => {
    const parsed = debtWireSchema.safeParse({ answers: "claimed-type", file: "src/a.ts" });

    expect(parsed).toEqual({
      success: true,
      data: { file: "src/a.ts", answers: { reaches: "whole-symptom", symptom: "claimed-type" } },
    });
  });

  it("reads a symptom and one of its checks, written <symptom>#<check>, as a record reaching that check", () => {
    const parsed = statedAuthorisedLocationWireSchema.safeParse({
      answers: "claimed-type#cast-expressions",
      file: "src/a.ts",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whyChain: CAUSAL_WHY_CHAIN,
    });

    expect(parsed).toEqual({
      success: true,
      data: {
        file: "src/a.ts",
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whyChain: CAUSAL_WHY_CHAIN,
        answers: { reaches: "one-check", symptom: "claimed-type", check: "cast-expressions" },
      },
    });
  });

  it("refuses a stated authorised location whose whyChain gives rootCheck, the version 1 name, asking for rootEvidence", () => {
    const parsed = statedAuthorisedLocationWireSchema.safeParse({
      answers: "claimed-type",
      file: "src/a.ts",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whyChain: {
        whys: CAUSAL_WHY_CHAIN.whys,
        rootCause: CAUSAL_WHY_CHAIN.rootCause,
        rootCheck: CAUSAL_WHY_CHAIN.rootEvidence,
        readback: CAUSAL_WHY_CHAIN.readback,
        owner: CAUSAL_WHY_CHAIN.owner,
      },
    });

    assert(!parsed.success);
    const [missing, obsolete] = parsed.error.issues;
    assert.isDefined(missing);
    assert.isDefined(obsolete);

    expect(parsed.error.issues).toHaveLength(2);
    expect(missing.path).toEqual(["whyChain", "rootEvidence"]);
    expect(missing.message).toBe(
      "`whyChain.rootEvidence` is required beside `readback` in a causal chain: name what was run or read today that shows the root still holds, with a path, record, measurement or link",
    );
    expect(obsolete.path).toEqual(["whyChain"]);
    expect(obsolete.message).toBe("`whyChain.rootCheck` is `whyChain.rootEvidence` in version 2");
  });

  it.each([
    { answers: "claimed-type#" },
    { answers: "#cast-expressions" },
    { answers: "claimed-type#cast-expressions#again" },
    { answers: "claimed-type#Cast" },
  ])("refuses $answers as the address a record answers", ({ answers }) => {
    const parsed = carriedAuthorisedLocationWireSchema.safeParse({
      answers,
      file: "src/a.ts",
      carried: { kind: "authorised-location" },
    });

    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert.isDefined(issue);

    expect(parsed.error.issues).toHaveLength(1);
    expect(issue.path).toEqual(["answers"]);
  });

  it("reads the target type a stated authorised location names", () => {
    const location = {
      answers: "claimed-type#unlisted-cast-site",
      file: "src/adapters/rows.ts",
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
      whyChain: CAUSAL_WHY_CHAIN,
      targetType: "ReadonlyArray<RowShape>",
    };

    const parsed = statedAuthorisedLocationWireSchema.safeParse(location);

    expect(parsed).toEqual({
      success: true,
      data: {
        ...location,
        answers: { reaches: "one-check", symptom: "claimed-type", check: "unlisted-cast-site" },
      },
    });
  });

  it.each([
    { outsideParty: "c:/Users/x" },
    { outsideParty: String.raw`c:\Users` },
    { outsideParty: "C:/Users/x" },
    { outsideParty: "file:///etc/x.js" },
    { outsideParty: "file:./local.ts" },
    { outsideParty: "./local.ts" },
    { outsideParty: "../src/x.ts" },
    { outsideParty: "/etc/x.js" },
    { outsideParty: "pkg/../../src/x" },
    { outsideParty: "@scope/pkg/../x" },
    { outsideParty: "lodash/fp" },
    { outsideParty: "Not A Package" },
  ])(
    "refuses $outsideParty as an outside party, since it is no package's name, module or scheme",
    ({ outsideParty }) => {
      const parsed = statedAuthorisedLocationWireSchema.safeParse({
        answers: "outside-import-past-a-boundary#import-or-require",
        file: "src/adapters/files.ts",
        case: "adapter-per-outside-party",
        owes: "external-behaviour-sits-at-a-boundary",
        whyChain: CAUSAL_WHY_CHAIN,
        outsideParty,
      });

      assert(!parsed.success);
      const [issue] = parsed.error.issues;
      assert.isDefined(issue);

      expect(parsed.error.issues).toHaveLength(1);
      expect(issue.path).toEqual(["outsideParty"]);
    },
  );

  it.each([
    { outsideParty: "zod" },
    { outsideParty: "@scope/pkg" },
    { outsideParty: "node:fs" },
    { outsideParty: "node:" },
    { outsideParty: "jsr:@std/path" },
  ])("accepts $outsideParty as an outside party", ({ outsideParty }) => {
    const accepted = statedAuthorisedLocationWireSchema.safeParse({
      answers: "outside-import-past-a-boundary#import-or-require",
      file: "src/adapters/files.ts",
      case: "adapter-per-outside-party",
      owes: "external-behaviour-sits-at-a-boundary",
      whyChain: CAUSAL_WHY_CHAIN,
      outsideParty,
    }).success;

    expect(accepted).toBe(true);
  });

  it.each([
    {
      entry: {
        answers: "claimed-type",
        file: "src/a.ts",
        carried: { kind: "authorised-location" },
      },
      form: true,
    },
    { entry: { answers: "claimed-type", file: "src/a.ts" }, form: false },
    { entry: "claimed-type", form: false },
  ])("tells a carried record by its carried key: $entry", ({ entry, form }) => {
    const carried = carriedFormSchema.safeParse(entry).success;

    expect(carried).toBe(form);
  });
});

it.each([0, 2])("accepts a whole count of %s on a debt row", (findings) => {
  const entry = { answers: "claimed-type#cast-expressions", file: "src/cart.ts", findings };

  const parsed = debtWireSchema.safeParse(entry);

  assert(parsed.success);

  expect(parsed.data.findings).toBe(findings);
});

it.each([-1, 1.5, "2"])("refuses an invalid debt finding count %s", (findings) => {
  const entry = { answers: "claimed-type#cast-expressions", file: "src/cart.ts", findings };

  const parsed = debtWireSchema.safeParse(entry);

  expect(parsed.success).toBe(false);
});

it.each([1, 2])("accepts a positive held count of %s on a debt row", (held) => {
  const entry = {
    answers: "claimed-type#cast-expressions",
    file: "src/cart.ts",
    findings: 2,
    held,
  };

  const parsed = debtWireSchema.safeParse(entry);

  expect(parsed).toEqual({
    success: true,
    data: {
      answers: { reaches: "one-check", symptom: "claimed-type", check: "cast-expressions" },
      file: "src/cart.ts",
      findings: 2,
      held,
    },
  });
});

it.each([-1, 0, 0.5, "1"])("refuses an invalid held count %s", (held) => {
  const entry = {
    answers: "claimed-type#cast-expressions",
    file: "src/cart.ts",
    findings: 2,
    held,
  };

  const parsed = debtWireSchema.safeParse(entry);

  expect(parsed.success).toBe(false);
});
