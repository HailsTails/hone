import { describe, expect, it } from "vitest";

import {
  createLegacyWhyChain,
  createWhyChain,
  type LegacyWhyChainDraft,
  type WhyChainDraft,
} from "./create-why-chain.ts";
import type { LegacyWhyChain } from "./discipline-exceptions/version-one-why-chain.ts";
import type { WhyChainFault } from "./why-chain-fault.ts";
import type { Why, WhyChain } from "./why-chain.ts";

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

const [FIRST, SECOND, THIRD, FOURTH, FIFTH] = CAUSAL_WHY_CHAIN.whys;

const LEGACY_WHY = {
  why: "why is the exception taken",
  because: "the matcher cannot express the tracker id",
  evidence: "a long enough sentence",
};

const LEGACY_WHY_CHAIN: LegacyWhyChain = {
  whys: [LEGACY_WHY, LEGACY_WHY, LEGACY_WHY, LEGACY_WHY, LEGACY_WHY],
  rootCause: "the audit's matcher predates the tracker id format",
  owner: "capture 01a0b421",
};

describe("createWhyChain", () => {
  it("creates a chain from a draft that runs cause to cause", () => {
    const chain = createWhyChain({ draft: CAUSAL_WHY_CHAIN });

    expect(chain).toEqual({ outcome: "ok", value: CAUSAL_WHY_CHAIN });
  });

  it.each([
    ["a URL", "https://github.com/example/project/pull/212"],
    ["a record number", "issue #385 ruling"],
    ["a measurement", "git grep counts 3 matches"],
    ["a file name", "the matcher in name-matcher.ts"],
    ["a dotted file name opening the text", "vitest.config.ts runs plain Vitest"],
    ["a file name glob", "a literal *.fixture.ts beside its subject"],
    ["a file name with a long extension", "the root build.gradle declares it"],
    ["a dotfile", "the repository .gitignore lists it"],
    ["a path holding a lookalike", "the index at src/n/a.ts module"],
  ])("takes evidence that is %s", (_label, evidence) => {
    const draft: WhyChainDraft = {
      ...CAUSAL_WHY_CHAIN,
      whys: [FIRST, SECOND, { ...THIRD, evidence }, FOURTH, FIFTH],
    };

    const chain = createWhyChain({ draft });

    expect(chain).toEqual({ outcome: "ok", value: draft });
  });

  it.each([
    ["prose naming a document", "Cloudflare Pages redirects documentation"],
    ["prose describing an assertion", "The assertion compares the whole field list with toEqual"],
    ["prose with an e.g. abbreviation", "the redirects documentation, e.g. the wiki"],
    ["prose with an i.e. abbreviation", "the hosting docs, i.e. the guide"],
    ["prose with and/or", "see the docs and/or the wiki"],
    ["a not-applicable note", "N/A - nothing to cite"],
    ["a yes or no answer", "yes/no answer from team"],
    ["an e.g. with no final dot", "e.g the redirect docs page"],
    ["a time of day", "approx a.m. meeting with lead"],
    ["a sentence run into the next", "the team said so.Then moved on"],
    ["an a.k.a. abbreviation", "a.k.a. the legacy factory"],
  ])("finds evidence that is %s to cite nothing checkable", (_label, evidence) => {
    const chain = createWhyChain({
      draft: {
        ...CAUSAL_WHY_CHAIN,
        whys: [FIRST, SECOND, { ...THIRD, evidence }, FOURTH, FIFTH],
      },
    });

    expect(chain).toEqual({
      outcome: "failed",
      error: [{ kind: "evidence-unlocated", position: 2 }],
    });
  });

  it.each<{
    readonly name: string;
    readonly changed: Partial<WhyChainDraft>;
    readonly fault: WhyChainFault;
  }>([
    {
      name: "a missing question",
      changed: { whys: [FIRST, { ...SECOND, why: undefined }, THIRD, FOURTH, FIFTH] },
      fault: { kind: "question-missing", position: 1 },
    },
    {
      name: "a placeholder answer",
      changed: { whys: [FIRST, SECOND, THIRD, { ...FOURTH, because: "tbd" }, FIFTH] },
      fault: { kind: "answer-missing", position: 3 },
    },
    {
      name: "located evidence that is too short to be real",
      changed: { whys: [FIRST, SECOND, THIRD, FOURTH, { ...FIFTH, evidence: "PR #212" }] },
      fault: { kind: "evidence-missing", position: 4 },
    },
    {
      name: "no root cause",
      changed: { rootCause: undefined },
      fault: { kind: "root-cause-missing" },
    },
    {
      name: "a root cause that restates the exception",
      changed: { rootCause: "there was no time to pay the monorepo debt down" },
      fault: { kind: "root-cause-restates-the-exception" },
    },
    {
      name: "no root evidence",
      changed: { rootEvidence: undefined },
      fault: { kind: "root-evidence-missing" },
    },
    {
      name: "root evidence that cites nothing checkable",
      changed: { rootEvidence: "the monorepo move is still incomplete today" },
      fault: { kind: "root-evidence-unlocated" },
    },
    { name: "no readback", changed: { readback: undefined }, fault: { kind: "readback-missing" } },
    { name: "no owner", changed: { owner: undefined }, fault: { kind: "owner-missing" } },
    {
      name: "a readback that reads nothing back",
      changed: {
        readback:
          "Older tools carry pre-monorepo patterns, so the audit refuses tracker ids in carve-out names.",
      },
      fault: { kind: "readback-without-therefore" },
    },
  ])("finds $name", ({ changed, fault }) => {
    const chain = createWhyChain({ draft: { ...CAUSAL_WHY_CHAIN, ...changed } });

    expect(chain).toEqual({ outcome: "failed", error: [fault] });
  });

  it("finds every fault at once, the chain's own parts before the links between them", () => {
    const chain = createWhyChain({
      draft: {
        ...CAUSAL_WHY_CHAIN,
        whys: [{ ...FIRST, evidence: undefined }, SECOND, THIRD, FOURTH, FIFTH],
        readback:
          "Older tools carry pre-monorepo patterns, so the audit refuses tracker ids in carve-out names.",
        owner: "H",
      },
    });

    expect(chain).toEqual({
      outcome: "failed",
      error: [
        { kind: "evidence-missing", position: 0 },
        { kind: "owner-missing" },
        { kind: "readback-without-therefore" },
      ],
    });
  });

  it("finds each part of an empty why missing", () => {
    const chain = createWhyChain({
      draft: { ...CAUSAL_WHY_CHAIN, whys: [{}, SECOND, THIRD, FOURTH, FIFTH] },
    });

    expect(chain).toEqual({
      outcome: "failed",
      error: [
        { kind: "question-missing", position: 0 },
        { kind: "answer-missing", position: 0 },
        { kind: "evidence-missing", position: 0 },
      ],
    });
  });

  it.each([
    { held: "four whys", whys: [FIRST, SECOND, THIRD, FOURTH] },
    { held: "six whys", whys: [FIRST, SECOND, THIRD, FOURTH, FIFTH, FIFTH] },
  ])("finds a chain of $held not to hold five", ({ whys }) => {
    const chain = createWhyChain({ draft: { ...CAUSAL_WHY_CHAIN, whys } });

    expect(chain).toEqual({ outcome: "failed", error: [{ kind: "whys-not-five" }] });
  });

  it("finds each part of an empty draft missing", () => {
    const chain = createWhyChain({ draft: {} });

    expect(chain).toEqual({
      outcome: "failed",
      error: [
        { kind: "whys-not-five" },
        { kind: "root-cause-missing" },
        { kind: "root-evidence-missing" },
        { kind: "readback-missing" },
        { kind: "owner-missing" },
      ],
    });
  });
});

describe("createLegacyWhyChain", () => {
  it("creates a chain whose whys need not link, nor their evidence be checkable", () => {
    const chain = createLegacyWhyChain({ draft: LEGACY_WHY_CHAIN });

    expect(chain).toEqual({ outcome: "ok", value: LEGACY_WHY_CHAIN });
  });

  it("takes an answer and evidence of twelve characters, and an owner of two", () => {
    const shortest = { ...LEGACY_WHY, because: "twelve chars", evidence: "twelve chars" };
    const draft: LegacyWhyChainDraft = {
      ...LEGACY_WHY_CHAIN,
      whys: [shortest, LEGACY_WHY, LEGACY_WHY, LEGACY_WHY, LEGACY_WHY],
      owner: "HG",
    };

    const chain = createLegacyWhyChain({ draft });

    expect(chain).toEqual({ outcome: "ok", value: draft });
  });

  it.each([
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
    "the gateway config omits the tracker id",
    "the testing harness never loaded the hook",
    "deadlines are stored as text in the tracker",
    "existing records carry no tracker id field",
    "no timeline was set for the migration",
    "the matcher outlived its naming scheme, an existing convention nobody revisited when the rule landed",
    "the port was introduced under a deadline that has since passed, and the temporary shape was never revisited",
    "the audit predates the rule and was left out of scope by the migration that introduced it",
    "the fixture shares a module-level cache, so the second case reads the first's state and the test was failing only in suite order",
  ])("takes the root cause %j, which only resembles a restatement", (rootCause) => {
    const chain = createLegacyWhyChain({ draft: { ...LEGACY_WHY_CHAIN, rootCause } });

    expect(chain).toEqual({ outcome: "ok", value: { ...LEGACY_WHY_CHAIN, rootCause } });
  });

  it.each<{ readonly name: string; readonly part: Partial<Why>; readonly fault: WhyChainFault }>([
    { name: "an empty why", part: { why: "" }, fault: { kind: "question-missing", position: 2 } },
    {
      name: "a why of only spaces",
      part: { why: "   " },
      fault: { kind: "question-missing", position: 2 },
    },
    {
      name: "a because of eleven characters padded with spaces",
      part: { because: "   eleven char   " },
      fault: { kind: "answer-missing", position: 2 },
    },
    {
      name: "a because of one repeated character padded with spaces",
      part: { because: "  aaaaaaaaaaaaaaaa  " },
      fault: { kind: "answer-missing", position: 2 },
    },
    {
      name: "evidence of eleven characters padded with spaces",
      part: { evidence: "   eleven char   " },
      fault: { kind: "evidence-missing", position: 2 },
    },
    {
      name: "evidence of one repeated character",
      part: { evidence: "xxxxxxxxxxxxxxxx" },
      fault: { kind: "evidence-missing", position: 2 },
    },
  ])("finds $name", ({ part, fault }) => {
    const chain = createLegacyWhyChain({
      draft: {
        ...LEGACY_WHY_CHAIN,
        whys: [LEGACY_WHY, LEGACY_WHY, { ...LEGACY_WHY, ...part }, LEGACY_WHY, LEGACY_WHY],
      },
    });

    expect(chain).toEqual({ outcome: "failed", error: [fault] });
  });

  it.each(["   eleven char   ", "zzzzzzzzzzzzzzzz", "   "])(
    "finds the root cause %j to name none",
    (rootCause) => {
      const chain = createLegacyWhyChain({ draft: { ...LEGACY_WHY_CHAIN, rootCause } });

      expect(chain).toEqual({ outcome: "failed", error: [{ kind: "root-cause-missing" }] });
    },
  );

  it("finds an owner of one character padded with spaces to name none", () => {
    const chain = createLegacyWhyChain({ draft: { ...LEGACY_WHY_CHAIN, owner: "  H  " } });

    expect(chain).toEqual({ outcome: "failed", error: [{ kind: "owner-missing" }] });
  });

  it.each([
    "the gate was failing on every push",
    "the check were red on every push",
    "the ci is broken on every push",
    "the build are failing on every push",
    "the lint was red on every push",
    "the test is broken on every push",
    "the gate were broken on every push",
    "the check are red on every push",
    "there was no time to pay it down",
    "no time to pay the debt down",
    "we had no time to pay it down",
    "we ran out of time on this record",
    "it is out of scope for this record",
    "it was out of scope for this record",
    "out of scope for this record",
    "the existing code does it this way",
    "the existing convention does it this way",
    "the existing pattern does it this way",
    "an existing code path does it this way",
    "an existing convention does it this way",
    "an existing pattern does it this way",
    "a time constraint on this record",
    "the time constraint on this record",
    "a deadline on this record",
    "the deadline on this record",
    "because the gate was failing on every push",
    "because there was no time to pay it down",
    "because no time was left for the debt",
    "because we had no time to pay it down",
    "because we ran out of time on this record",
    "because it was out of scope for this record",
    "because out of scope work was deferred",
    "because the existing code does it this way",
    "because an existing pattern does it this way",
    "because the time constraint on this record",
    "because a deadline on this record",
    "Because of The Gate Was Failing on every push",
    "BECAUSE OF THERE WAS NO TIME TO PAY IT DOWN",
    "Because of no time left for the debt",
    "because of We Had No Time to pay it down",
    "Because Of we ran out of time on this record",
    "because of It Is Out Of Scope for this record",
    "BECAUSE OF OUT OF SCOPE WORK ON THIS RECORD",
    "Because of the Existing Convention here",
    "because of AN EXISTING CODE path here",
    "Because of A Time Constraint on this record",
    "BECAUSE OF THE DEADLINE ON THIS RECORD",
    "THE CI WAS RED ON EVERY PUSH",
    "Out Of Scope for this record",
    "The Deadline on this record",
    "gate was failing on every push",
    "ci was red on every push",
    "the tests were failing on every push",
    "checks are red on every push",
    "the builds were broken on main",
    "CI was red on every push",
    "there was no time",
    "no time before the gate closed",
    "We ran out of time.",
    "it was out of scope",
    "it is the existing code path here",
    "it was an existing pattern here",
    "it is existing code in this package",
    "existing convention in this package",
    "a existing pattern in this package",
    "time constraint on this record",
    "deadline pressure on the lane",
    "because of a deadline",
    "Because the gate was failing",
    "   the gate was failing on every push",
  ])("finds the root cause %j to restate the exception", (rootCause) => {
    const chain = createLegacyWhyChain({ draft: { ...LEGACY_WHY_CHAIN, rootCause } });

    expect(chain).toEqual({
      outcome: "failed",
      error: [{ kind: "root-cause-restates-the-exception" }],
    });
  });
});
