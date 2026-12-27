import { describe, expect, it } from "vitest";

import { createLegacyWhyChain, type LegacyWhyChainDraft } from "./create-legacy-why-chain.ts";
import type { LegacyWhyChain } from "./version-one-why-chain.ts";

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
    {
      name: "a why with no question",
      whys: [LEGACY_WHY, LEGACY_WHY, { ...LEGACY_WHY, why: "" }, LEGACY_WHY, LEGACY_WHY],
      fault: { kind: "question-missing", position: 2 },
    },
    {
      name: "evidence of eleven characters padded with spaces",
      whys: [
        LEGACY_WHY,
        LEGACY_WHY,
        { ...LEGACY_WHY, evidence: "   eleven char   " },
        LEGACY_WHY,
        LEGACY_WHY,
      ],
      fault: { kind: "evidence-missing", position: 2 },
    },
    {
      name: "evidence of one repeated character",
      whys: [
        LEGACY_WHY,
        LEGACY_WHY,
        LEGACY_WHY,
        { ...LEGACY_WHY, evidence: "xxxxxxxxxxxxxxxx" },
        LEGACY_WHY,
      ],
      fault: { kind: "evidence-missing", position: 3 },
    },
  ] as const)("finds $name", ({ whys, fault }) => {
    const chain = createLegacyWhyChain({ draft: { ...LEGACY_WHY_CHAIN, whys } });

    expect(chain).toEqual({ outcome: "failed", error: [fault] });
  });

  it("finds every part of an empty draft missing", () => {
    const chain = createLegacyWhyChain({ draft: {} });

    expect(chain).toEqual({
      outcome: "failed",
      error: [{ kind: "whys-not-five" }, { kind: "root-cause-missing" }, { kind: "owner-missing" }],
    });
  });
});
