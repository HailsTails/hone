import { assert, describe, expect, it } from "vitest";

import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { FileCarveOutRecord } from "../../ports/upgrade/record-answer-oracle.ts";
import { recordInputsOf } from "./record-inputs.ts";

const AUDIT = "walker" as const;

const LOOPS_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [{ name: "walker" }, { name: "eslint" }],
  forms: [],
  findingSpecifics: [],
};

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

const CARVE_OUT = {
  kind: "file-carve-out",
  clause: LOOPS_CLAUSE,
  mechanism: AUDIT,
  reason: "legacy loop",
} satisfies Omit<FileCarveOutRecord, "file">;

const AUTHORISED = {
  kind: "authorised-location",
  clause: LOOPS_CLAUSE,
  mechanism: AUDIT,
  reason: "kept",
} satisfies Omit<Extract<ExceptionRecord, { readonly kind: "authorised-location" }>, "file">;

const CLAUSE_WIDE: Extract<ExceptionRecord, { readonly kind: "clause-wide-carve-out" }> = {
  kind: "clause-wide-carve-out",
  clause: LOOPS_CLAUSE,
  mechanism: AUDIT,
  reason: "generated",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
};

const CARVE_OUT_ENTRY = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "legacy loop",
} as const;

const AUTHORISED_ENTRY = {
  kind: "authorised-location",
  clause: "CD-15#loops",
  file: "src/b.ts",
  reason: "kept",
} as const;

const CLAUSE_WIDE_HEAD: HeadRecord = { kind: "clause-wide-carve-out", record: CLAUSE_WIDE };

describe("recordInputsOf", () => {
  it("gives a file carve-out the answer the oracle gave for that very record", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const carveOut: FileCarveOutRecord = { ...CARVE_OUT, file: aFile.value };
    const carveOutHead: HeadRecord = {
      kind: "file-carve-out",
      record: carveOut,
      entry: CARVE_OUT_ENTRY,
    };

    const recordInputs = recordInputsOf({
      heads: [carveOutHead],
      answered: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [{ ...carveOutHead, answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] } }],
    });
  });

  it("gives an authorised location the answer the oracle gave for that very record", () => {
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");
    const authorised: ExceptionRecord = { ...AUTHORISED, file: bFile.value };
    const authorisedHead: HeadRecord = {
      kind: "authorised-location",
      record: authorised,
      entry: AUTHORISED_ENTRY,
    };

    const recordInputs = recordInputsOf({
      heads: [authorisedHead],
      answered: [
        {
          kind: "authorised-location",
          record: authorised,
          answer: { reach: "answered-checks", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });

    expect(recordInputs).toEqual({
      outcome: "ok",
      value: [
        { ...authorisedHead, answer: { reach: "answered-checks", checks: [LOOP_KEYWORD_LOOPS] } },
      ],
    });
  });

  it("passes a clause-wide carve-out through as it was read, and keeps every record in the order it came", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");
    const carveOut: FileCarveOutRecord = { ...CARVE_OUT, file: aFile.value };
    const authorised: ExceptionRecord = { ...AUTHORISED, file: bFile.value };
    const carveOutHead: HeadRecord = {
      kind: "file-carve-out",
      record: carveOut,
      entry: CARVE_OUT_ENTRY,
    };
    const authorisedHead: HeadRecord = {
      kind: "authorised-location",
      record: authorised,
      entry: AUTHORISED_ENTRY,
    };

    const recordInputs = recordInputsOf({
      heads: [authorisedHead, carveOutHead, CLAUSE_WIDE_HEAD],
      answered: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: { credit: "nothing" },
        },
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
        CLAUSE_WIDE_HEAD,
      ],
    });
  });

  it("fails naming the clause and file of an authorised location the oracle gave no answer for", () => {
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");
    const authorised: ExceptionRecord = { ...AUTHORISED, file: bFile.value };
    const authorisedHead: HeadRecord = {
      kind: "authorised-location",
      record: authorised,
      entry: AUTHORISED_ENTRY,
    };

    const recordInputs = recordInputsOf({ heads: [authorisedHead], answered: [] });

    expect(recordInputs).toEqual({
      outcome: "failed",
      error: { kind: "location-unanswered", clause: "CD-15#loops", file: "src/b.ts" },
    });
  });

  it("fails naming the clause and file of a file carve-out the oracle gave no answer for", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const carveOut: FileCarveOutRecord = { ...CARVE_OUT, file: aFile.value };
    const carveOutHead: HeadRecord = {
      kind: "file-carve-out",
      record: carveOut,
      entry: CARVE_OUT_ENTRY,
    };

    const recordInputs = recordInputsOf({ heads: [carveOutHead], answered: [] });

    expect(recordInputs).toEqual({
      outcome: "failed",
      error: { kind: "carve-out-unanswered", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });
});
