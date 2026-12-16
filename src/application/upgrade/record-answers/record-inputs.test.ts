import { assert, describe, expect, it } from "vitest";

import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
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

const createLoopKeywordLoops = (request: { readonly loops: ClauseAddress }): Check => ({
  ...LOOP_KEYWORD_LOOPS,
  clause: request.loops,
});

const createCarveOutFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly file: RepoPath;
}) => {
  const carveOut: FileCarveOutRecord = {
    kind: "file-carve-out",
    clause: request.loops,
    mechanism: AUDIT,
    file: request.file,
    reason: "legacy loop",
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

  return { carveOut, carveOutHead };
};

const createAuthorisedFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly file: RepoPath;
}) => {
  const authorised: Extract<ExceptionRecord, { readonly kind: "authorised-location" }> = {
    kind: "authorised-location",
    clause: request.loops,
    mechanism: AUDIT,
    file: request.file,
    reason: "kept",
  };

  const authorisedHead: HeadRecord = {
    kind: "authorised-location",
    record: authorised,
    entry: { kind: "authorised-location", clause: "CD-15#loops", file: "src/b.ts", reason: "kept" },
  };

  return { authorised, authorisedHead };
};

describe("recordInputsOf", () => {
  it("gives a file carve-out the answer the oracle gave for that very record", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const loopKeywordLoops = createLoopKeywordLoops({ loops: loops.value });
    const { carveOut, carveOutHead } = createCarveOutFixtures({
      loops: loops.value,
      file: file.value,
    });

    const recordInputs = recordInputsOf({
      heads: [carveOutHead],
      answered: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: { credit: "findings", checks: [loopKeywordLoops] },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [
        {
          ...carveOutHead,
          answer: { credit: "findings", checks: [loopKeywordLoops] },
        },
      ],
    });
  });

  it("gives an authorised location the answer the oracle gave for that very record", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/b.ts");
    assert(file.outcome === "ok");
    const loopKeywordLoops = createLoopKeywordLoops({ loops: loops.value });
    const { authorised, authorisedHead } = createAuthorisedFixtures({
      loops: loops.value,
      file: file.value,
    });

    const recordInputs = recordInputsOf({
      heads: [authorisedHead],
      answered: [
        {
          kind: "authorised-location",
          record: authorised,
          answer: { reach: "answered-checks", checks: [loopKeywordLoops] },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [
        {
          ...authorisedHead,
          answer: { reach: "answered-checks", checks: [loopKeywordLoops] },
        },
      ],
    });
  });

  it("passes a clause-wide carve-out through as it was read", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const clauseWideHead: HeadRecord = {
      kind: "clause-wide-carve-out",
      record: {
        kind: "clause-wide-carve-out",
        clause: loops.value,
        mechanism: AUDIT,
        reason: "generated",
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      },
    };

    const recordInputs = recordInputsOf({ heads: [clauseWideHead], answered: [] });

    expect(recordInputs).toEqual({ outcome: "ok", value: [clauseWideHead] });
  });

  it("keeps every record in the order it came", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const files = everyOk({ entries: ["src/a.ts", "src/b.ts"] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [carveOutFile, authorisedFile] = files.value;
    const carveOutFixtures = createCarveOutFixtures({ loops: loops.value, file: carveOutFile });
    const authorisedFixtures = createAuthorisedFixtures({
      loops: loops.value,
      file: authorisedFile,
    });
    const { carveOut, carveOutHead } = carveOutFixtures;
    const { authorised, authorisedHead } = authorisedFixtures;
    const clauseWideHead: HeadRecord = {
      kind: "clause-wide-carve-out",
      record: {
        kind: "clause-wide-carve-out",
        clause: loops.value,
        mechanism: AUDIT,
        reason: "generated",
        whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
      },
    };

    const recordInputs = recordInputsOf({
      heads: [authorisedHead, carveOutHead, clauseWideHead],
      answered: [
        { kind: "file-carve-out", record: carveOut, answer: { credit: "nothing" } },
        {
          kind: "authorised-location",
          record: authorised,
          answer: { reach: "whole-clause" },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [
        { ...authorisedHead, answer: { reach: "whole-clause" } },
        { ...carveOutHead, answer: { credit: "nothing" } },
        clauseWideHead,
      ],
    });
  });

  it("fails naming the clause and file of an authorised location the oracle gave no answer for", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/b.ts");
    assert(file.outcome === "ok");
    const { authorisedHead } = createAuthorisedFixtures({ loops: loops.value, file: file.value });

    const recordInputs = recordInputsOf({ heads: [authorisedHead], answered: [] });

    expect(recordInputs).toEqual({
      outcome: "failed",
      error: { kind: "location-unanswered", clause: "CD-15#loops", file: "src/b.ts" },
    });
  });

  it("fails naming the clause and file of a file carve-out the oracle gave no answer for", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const { carveOutHead } = createCarveOutFixtures({ loops: loops.value, file: file.value });

    const recordInputs = recordInputsOf({ heads: [carveOutHead], answered: [] });

    expect(recordInputs).toEqual({
      outcome: "failed",
      error: { kind: "carve-out-unanswered", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });
});
