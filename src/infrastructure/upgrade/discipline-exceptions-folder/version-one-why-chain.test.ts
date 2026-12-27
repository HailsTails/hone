import { describe, expect, it } from "vitest";

import type {
  LegacyWhyChain,
  VersionOneWhyChain,
} from "../../../domain/records/upgrade/discipline-exceptions/version-one-why-chain.ts";
import { readLegacyWhyChain, readVersionOneWhyChain } from "./version-one-why-chain.ts";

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

const LEGACY_WHY_CHAIN: LegacyWhyChain = {
  whys: VERSION_ONE_CAUSAL_WHY_CHAIN.whys,
  rootCause: VERSION_ONE_CAUSAL_WHY_CHAIN.rootCause,
  owner: "capture 01a0b421",
};

describe("readVersionOneWhyChain", () => {
  it("reads a chain that runs cause to cause, keeping its rootCheck", () => {
    const chain = readVersionOneWhyChain({ whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN });

    expect(chain).toEqual({ outcome: "ok", value: VERSION_ONE_CAUSAL_WHY_CHAIN });
  });

  it("finds a chain without rootCheck and readback to be missing both", () => {
    const chain = readVersionOneWhyChain({ whyChain: LEGACY_WHY_CHAIN });

    expect(chain).toEqual({
      outcome: "failed",
      error: [{ kind: "root-evidence-missing" }, { kind: "readback-missing" }],
    });
  });

  it("does not read the version 2 name rootEvidence as a rootCheck", () => {
    const chain = readVersionOneWhyChain({
      whyChain: {
        ...LEGACY_WHY_CHAIN,
        rootEvidence: VERSION_ONE_CAUSAL_WHY_CHAIN.rootCheck,
        readback: VERSION_ONE_CAUSAL_WHY_CHAIN.readback,
      },
    });

    expect(chain).toEqual({ outcome: "failed", error: [{ kind: "root-evidence-missing" }] });
  });
});

describe("readLegacyWhyChain", () => {
  it("reads a chain with no rootCheck or readback, leaving out what else it holds", () => {
    const chain = readLegacyWhyChain({ whyChain: { ...LEGACY_WHY_CHAIN, remark: "x" } });

    expect(chain).toEqual({ outcome: "ok", value: LEGACY_WHY_CHAIN });
  });

  it("gives the faults found in a chain of the right shape", () => {
    const chain = readLegacyWhyChain({ whyChain: { ...LEGACY_WHY_CHAIN, owner: "" } });

    expect(chain).toEqual({ outcome: "failed", error: [{ kind: "owner-missing" }] });
  });
});

describe("a version 1 why chain with no whys", () => {
  it("is refused by readLegacyWhyChain for not holding five", () => {
    const chain = readLegacyWhyChain({ whyChain: { ...LEGACY_WHY_CHAIN, whys: [] } });

    expect(chain).toEqual({ outcome: "failed", error: [{ kind: "whys-not-five" }] });
  });
});

describe("a version 1 why chain that is not a chain", () => {
  it.each([
    { name: "readLegacyWhyChain", readChain: readLegacyWhyChain },
    { name: "readVersionOneWhyChain", readChain: readVersionOneWhyChain },
  ])("is refused by $name at its field, whatever it is", ({ readChain }) => {
    const absent = readChain({ whyChain: undefined });
    const text = readChain({ whyChain: "five whys" });

    expect(absent).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["whyChain"], refusal: { kind: "missing" } }],
    });
    expect(text).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["whyChain"],
          refusal: { kind: "wrong-type", type: "object" },
        },
      ],
    });
  });
});
