import { assert, describe, expect, it } from "vitest";

import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { projectionHolding } from "./projection-holding.ts";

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

const ESLINT = "eslint" as const;
const FACTORY = "src/factory.ts";
const OTHER_FILE = "src/a.ts";

const createFactoryLocation = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "authorised-location",
    provenance: {
      kind: "existing-authorisation",
      source:
        "fictional unit fixture mechanisms/eslint/runner/projection-holding.test.ts#FACTORY_LOCATION; not historical authorisation",
    },
    clause: request.classSyntax,
    mechanism: ESLINT,
    reason: "the wrapping factory for the library",
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "file">;

const createFactoryCarveOut = (request: { readonly classSyntax: ClauseAddress }) =>
  ({
    kind: "file-carve-out",
    clause: request.classSyntax,
    mechanism: ESLINT,
    reason: "Inherited class awaiting paydown",
  }) satisfies Omit<Extract<ExceptionRecord, { kind: "file-carve-out" }>, "file">;

const createClauseWide = (request: { readonly classSyntax: ClauseAddress }): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.classSyntax,
  mechanism: ESLINT,
  reason: "Class syntax carved out during migration",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
});

describe("projectionHolding", () => {
  it("is projected-off for the file an authorised location names, on its clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryLocation = createFactoryLocation({ classSyntax: classSyntax.value });
    const factory = createRepoPath(FACTORY);
    assert(factory.outcome === "ok");

    const holding = projectionHolding({
      records: [{ ...factoryLocation, file: factory.value }],
      clause: classSyntax.value,
      file: factory.value,
    });

    expect(holding).toBe("projected-off");
  });

  it("is projected-off for the file a file carve-out names, on its clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryCarveOut = createFactoryCarveOut({ classSyntax: classSyntax.value });
    const factory = createRepoPath(FACTORY);
    assert(factory.outcome === "ok");

    const holding = projectionHolding({
      records: [{ ...factoryCarveOut, file: factory.value }],
      clause: classSyntax.value,
      file: factory.value,
    });

    expect(holding).toBe("projected-off");
  });

  it("is projected-off for any file under a clause-wide carve-out on its clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const clauseWide = createClauseWide({ classSyntax: classSyntax.value });
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");

    const holding = projectionHolding({
      records: [clauseWide],
      clause: classSyntax.value,
      file: otherFile.value,
    });

    expect(holding).toBe("projected-off");
  });

  it("is not-held for a file no record names", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factoryLocation = createFactoryLocation({ classSyntax: classSyntax.value });
    const paths = everyOk({
      entries: [FACTORY, OTHER_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [factory, otherFile] = paths.value;

    const holding = projectionHolding({
      records: [{ ...factoryLocation, file: factory }],
      clause: classSyntax.value,
      file: otherFile,
    });

    expect(holding).toBe("not-held");
  });

  it("is not-held for a file whose record names another clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noForOf = createClauseAddress("CD-15#no-for-of");
    assert(noForOf.outcome === "ok");
    const factoryLocation = createFactoryLocation({ classSyntax: classSyntax.value });
    const factory = createRepoPath(FACTORY);
    assert(factory.outcome === "ok");

    const holding = projectionHolding({
      records: [{ ...factoryLocation, file: factory.value }],
      clause: noForOf.value,
      file: factory.value,
    });

    expect(holding).toBe("not-held");
  });

  it("is not-held under a clause-wide carve-out on another clause", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const noForOf = createClauseAddress("CD-15#no-for-of");
    assert(noForOf.outcome === "ok");
    const clauseWide = createClauseWide({ classSyntax: classSyntax.value });
    const factory = createRepoPath(FACTORY);
    assert(factory.outcome === "ok");

    const holding = projectionHolding({
      records: [clauseWide],
      clause: noForOf.value,
      file: factory.value,
    });

    expect(holding).toBe("not-held");
  });

  it("is not-held when there are no records", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const factory = createRepoPath(FACTORY);
    assert(factory.outcome === "ok");

    const holding = projectionHolding({
      records: [],
      clause: classSyntax.value,
      file: factory.value,
    });

    expect(holding).toBe("not-held");
  });
});
