import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../repository/repo-path.ts";
import { createClauseAddress } from "../../../rule-set/upgrade/create-clause-address.ts";
import { legacyChainsIn, recordImportOf } from "./exception-entry.ts";

const LEGACY_CHAIN = { whys: [], rootCause: "the matcher is older than the ids", owner: "tools" };

const CAUSAL_CHAIN = { ...LEGACY_CHAIN, rootCheck: "git grep slug", readback: "ids are refused" };

const LOCATION = {
  kind: "authorised-location",
  clause: "CD-14#class-syntax",
  file: "src/factory.ts",
  reason: "the wrapping factory",
} as const;

describe("recordImportOf", () => {
  it.each([
    {
      name: "a record resting on its provenance alone",
      evidence: { provenance: { kind: "existing-authorisation", source: "old/cd-14.json#2" } },
      expected: { imported: "yes", source: "old/cd-14.json#2" },
    },
    { name: "a record with neither evidence", evidence: {}, expected: { imported: "no" } },
    {
      name: "a record with a why-chain beside its provenance",
      evidence: {
        whyChain: {
          whys: [
            { why: "why wrap it", because: "one owner", evidence: "src/a.ts:1" },
            { why: "why one owner", because: "it changes once", evidence: "src/a.ts:2" },
            { why: "why once", because: "the library moves", evidence: "src/a.ts:3" },
            { why: "why does it move", because: "it is young", evidence: "src/a.ts:4" },
            { why: "why is it young", because: "it began in May", evidence: "src/a.ts:5" },
          ],
          rootCause: "the library is young",
          owner: "tools",
        },
        provenance: { kind: "existing-authorisation", source: "old/cd-14.json#2" },
      },
      expected: { imported: "no" },
    },
  ] as const)("is $expected.imported for $name", ({ evidence, expected }) => {
    const clause = createClauseAddress("CD-14#class-syntax");
    assert(clause.outcome === "ok");
    const file = createRepoPath("src/factory.ts");
    assert(file.outcome === "ok");

    const imported = recordImportOf({
      record: {
        kind: "authorised-location",
        clause: clause.value,
        mechanism: "walker",
        file: file.value,
        reason: "the wrapping factory",
        ...evidence,
      },
    });

    expect(imported).toEqual(expected);
  });
});

describe("legacyChainsIn", () => {
  it.each([
    {
      name: "one entry of two holds a legacy chain",
      entries: [
        { ...LOCATION, whyChain: CAUSAL_CHAIN },
        { ...LOCATION, whyChain: LEGACY_CHAIN },
      ],
      expected: "present",
    },
    {
      name: "every chain is causal or absent",
      entries: [LOCATION, { ...LOCATION, whyChain: CAUSAL_CHAIN }],
      expected: "absent",
    },
  ] as const)("is $expected when $name", ({ entries, expected }) => {
    const chains = legacyChainsIn({ entries });

    expect(chains).toBe(expected);
  });
});
