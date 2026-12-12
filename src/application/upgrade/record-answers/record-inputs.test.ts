import { assert, describe, expect, it } from "vitest";

import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import type { FileCarveOutRecord } from "../../ports/upgrade/record-answer-oracle.ts";
import { recordInputsOf } from "./record-inputs.ts";

const AUDIT = "walker" as const;

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [{ name: "walker" }, { name: "eslint" }],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const VERSION_ONE_CAUSAL_WHY_CHAIN: VersionOneWhyChain = {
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
  rootCheck:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const createRecordFixtures = (request: { readonly loops: ClauseAddress }) => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: request.loops };

  const carveOut: FileCarveOutRecord = {
    kind: "file-carve-out",
    clause: request.loops,
    mechanism: AUDIT,
    file: repoPathOf("src/a.ts"),
    reason: "legacy loop",
  };

  const authorised: Extract<ExceptionRecord, { readonly kind: "authorised-location" }> = {
    kind: "authorised-location",
    clause: request.loops,
    mechanism: AUDIT,
    file: repoPathOf("src/b.ts"),
    reason: "kept",
  };

  const clauseWide: Extract<ExceptionRecord, { readonly kind: "clause-wide-carve-out" }> = {
    kind: "clause-wide-carve-out",
    clause: request.loops,
    mechanism: AUDIT,
    reason: "generated",
    whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
  };

  const carveOutHead: HeadRecord = {
    kind: "file-carve-out",
    record: carveOut,
    entry: {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
    },
  };

  const authorisedHead: HeadRecord = {
    kind: "authorised-location",
    record: authorised,
    entry: { kind: "authorised-location", clause: "CD-15#loops", file: "src/b.ts", reason: "kept" },
  };

  const clauseWideHead: HeadRecord = { kind: "clause-wide-carve-out", record: clauseWide };

  return { loopKeywordLoops, carveOut, authorised, carveOutHead, authorisedHead, clauseWideHead };
};

describe("recordInputsOf", () => {
  it("gives a file carve-out the answer the oracle gave for that very record", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const fixtures = createRecordFixtures({ loops: loops.value });

    const recordInputs = recordInputsOf({
      heads: [fixtures.carveOutHead],
      answered: [
        {
          kind: "file-carve-out",
          record: fixtures.carveOut,
          answer: { credit: "findings", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [
        {
          ...fixtures.carveOutHead,
          answer: { credit: "findings", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });
  });

  it("gives an authorised location the answer the oracle gave for that very record", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const fixtures = createRecordFixtures({ loops: loops.value });

    const recordInputs = recordInputsOf({
      heads: [fixtures.authorisedHead],
      answered: [
        {
          kind: "authorised-location",
          record: fixtures.authorised,
          answer: { reach: "answered-checks", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [
        {
          ...fixtures.authorisedHead,
          answer: { reach: "answered-checks", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });
  });

  it("passes a clause-wide carve-out through as it was read, and keeps every record in the order it came", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const fixtures = createRecordFixtures({ loops: loops.value });

    const recordInputs = recordInputsOf({
      heads: [fixtures.authorisedHead, fixtures.carveOutHead, fixtures.clauseWideHead],
      answered: [
        { kind: "file-carve-out", record: fixtures.carveOut, answer: { credit: "nothing" } },
        {
          kind: "authorised-location",
          record: fixtures.authorised,
          answer: { reach: "whole-clause" },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [
        { ...fixtures.authorisedHead, answer: { reach: "whole-clause" } },
        { ...fixtures.carveOutHead, answer: { credit: "nothing" } },
        fixtures.clauseWideHead,
      ],
    });
  });

  it("fails naming the clause and file of an authorised location the oracle gave no answer for", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { authorisedHead } = createRecordFixtures({ loops: loops.value });

    const recordInputs = recordInputsOf({ heads: [authorisedHead], answered: [] });

    expect(recordInputs).toEqual({
      outcome: "failed",
      error: { kind: "location-unanswered", clause: "CD-15#loops", file: "src/b.ts" },
    });
  });

  it("fails naming the clause and file of a file carve-out the oracle gave no answer for", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { carveOutHead } = createRecordFixtures({ loops: loops.value });

    const recordInputs = recordInputsOf({ heads: [carveOutHead], answered: [] });

    expect(recordInputs).toEqual({
      outcome: "failed",
      error: { kind: "carve-out-unanswered", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });
});
