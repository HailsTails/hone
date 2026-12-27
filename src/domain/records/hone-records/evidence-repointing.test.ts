import { describe, expect, it } from "vitest";

import type { PointAddress } from "../../language-layer/symptom-catalogue.ts";
import type { OwnedName } from "../../rule-set/rule-set-identity.ts";
import type { WhyChain } from "../why-chain.ts";
import { mapHoldingsToChangedFields } from "./evidence-repointing.ts";
import type { StatedHolding } from "./hone-record.ts";

const OWES: PointAddress = { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" };

const GIVES_A_VALUE_ITS_TYPE: OwnedName = { ruleSet: "hone", name: "gives-a-value-its-type" };

const WHY_CHAIN: WhyChain = {
  whys: [
    { why: "Why one?", because: "Because one.", evidence: "src/one.ts:1" },
    { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
    { why: "Why three?", because: "Because three.", evidence: "src/three.ts:3" },
    { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
    { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
  ],
  rootCause: "The root.",
  rootEvidence: "`git grep root` shows src/root.ts:9",
  readback: "The root, therefore five.",
  owner: "capture 01a0b421",
};

const HELD: StatedHolding = {
  binding: {},
  held: "stated",
  owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
  whyChain: WHY_CHAIN,
};

describe("mapHoldingsToChangedFields", () => {
  it("finds nothing changed between two holdings stating the same", () => {
    const given: StatedHolding = { ...HELD };

    const changed = mapHoldingsToChangedFields({ held: HELD, given });

    expect(changed).toEqual([]);
  });

  it("marks a changed evidence and root evidence repointable", () => {
    const given: StatedHolding = {
      binding: {},
      held: "stated",
      owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
      whyChain: {
        ...WHY_CHAIN,
        whys: [
          { why: "Why one?", because: "Because one.", evidence: "src/one.ts:1" },
          { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
          { why: "Why three?", because: "Because three.", evidence: "src/three.ts:4-6" },
          { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
          { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
        ],
        rootEvidence: "`git grep root` shows src/root.ts:12",
      },
    };

    const changed = mapHoldingsToChangedFields({ held: HELD, given });

    expect(changed).toEqual([
      { path: ["whyChain", "whys", 2, "evidence"], role: "repointable" },
      { path: ["whyChain", "rootEvidence"], role: "repointable" },
    ]);
  });

  it("marks every other changed field of the why chain and its owing kept", () => {
    const given: StatedHolding = {
      binding: {},
      held: "stated",
      owing: {
        matches: "not-the-catalogue",
        note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
      },
      whyChain: {
        whys: [
          { why: "Why one again?", because: "Because one.", evidence: "src/one.ts:1" },
          { why: "Why two?", because: "Because two, said again.", evidence: "src/two.ts:2" },
          { why: "Why three?", because: "Because three.", evidence: "src/three.ts:3" },
          { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
          { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
        ],
        rootCause: "Another root.",
        rootEvidence: "`git grep root` shows src/root.ts:9",
        readback: "Another root, therefore five.",
        owner: "capture 02b0c532",
      },
    };

    const changed = mapHoldingsToChangedFields({ held: HELD, given });

    expect(changed).toEqual([
      { path: ["case"], role: "kept" },
      { path: ["whyChain", "whys", 0, "why"], role: "kept" },
      { path: ["whyChain", "whys", 1, "because"], role: "kept" },
      { path: ["whyChain", "rootCause"], role: "kept" },
      { path: ["whyChain", "readback"], role: "kept" },
      { path: ["whyChain", "owner"], role: "kept" },
    ]);
  });

  it("marks the owes kept when the given one is not owed by the same case", () => {
    const given: StatedHolding = {
      ...HELD,
      owing: {
        matches: "not-the-catalogue",
        note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "one-owner" },
      },
    };

    const changed = mapHoldingsToChangedFields({ held: HELD, given });

    expect(changed).toEqual([{ path: ["owes"], role: "kept" }]);
  });
});
