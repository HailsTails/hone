import { assert, describe, expect, it } from "vitest";

import type { Case, Pointed, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { WhyChain } from "../why-chain.ts";
import { mapLocationsToChangedFields } from "./evidence-repointing.ts";
import type { AuthorisedLocation } from "./hone-record.ts";

const CLAIMED_TYPE: SymptomAddress = { ruleSet: "hone", name: "claimed-type" };

const OWES: Pointed = {
  kind: "rule",
  rule: {
    ruleSet: TOOL_RULE_SET,
    name: "declared-not-asserted",
    title: "Declared, not asserted",
    principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides", title: "One place decides" },
    standing: "accepted",
  },
};

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [OWES],
};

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

const HELD = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CLAIMED_TYPE } },
  holding: {
    binding: {},
    held: "stated",
    owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
    whyChain: WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

describe("mapLocationsToChangedFields", () => {
  it("finds nothing changed between two locations stating the same", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const given: AuthorisedLocation = { ...HELD, file: webhookFile.value };

    const changed = mapLocationsToChangedFields({
      held: { ...HELD, file: webhookFile.value },
      given,
    });

    expect(changed).toEqual([]);
  });

  it("marks a changed evidence and root evidence repointable", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const given: AuthorisedLocation = {
      ...HELD,
      file: webhookFile.value,
      holding: {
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
      },
    };

    const changed = mapLocationsToChangedFields({
      held: { ...HELD, file: webhookFile.value },
      given,
    });

    expect(changed).toEqual([
      { path: ["whyChain", "whys", 2, "evidence"], role: "repointable" },
      { path: ["whyChain", "rootEvidence"], role: "repointable" },
    ]);
  });

  it("marks every other changed field of the why chain and its owing kept", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const given: AuthorisedLocation = {
      ...HELD,
      file: webhookFile.value,
      holding: {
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
      },
    };

    const changed = mapLocationsToChangedFields({
      held: { ...HELD, file: webhookFile.value },
      given,
    });

    expect(changed).toEqual([
      { path: ["case"], role: "kept" },
      { path: ["whyChain", "whys", 0, "why"], role: "kept" },
      { path: ["whyChain", "whys", 1, "because"], role: "kept" },
      { path: ["whyChain", "rootCause"], role: "kept" },
      { path: ["whyChain", "readback"], role: "kept" },
      { path: ["whyChain", "owner"], role: "kept" },
    ]);
  });

  it("marks the case, owes and why chain kept when the held location is carried, since it states none", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const held: AuthorisedLocation = {
      ...HELD,
      file: webhookFile.value,
      holding: {
        binding: {},
        held: "carried",
        entry: {},
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "established" },
      },
    };

    const changed = mapLocationsToChangedFields({
      held,
      given: { ...HELD, file: webhookFile.value },
    });

    expect(changed).toEqual([
      { path: ["case"], role: "kept" },
      { path: ["owes"], role: "kept" },
      { path: ["whyChain"], role: "kept" },
    ]);
  });

  it("marks the case and owes kept when either location's check is unknown, so its case and owes cannot be compared", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const given: AuthorisedLocation = {
      ...HELD,
      file: webhookFile.value,
      holding: {
        binding: {},
        held: "stated",
        owing: {
          matches: "not-the-catalogue",
          note: { kind: "unknown-check", symptom: CLAIMED_TYPE, check: "cast-old" },
        },
        whyChain: WHY_CHAIN,
      },
    };

    const changed = mapLocationsToChangedFields({
      held: { ...HELD, file: webhookFile.value },
      given,
    });

    expect(changed).toEqual([
      { path: ["case"], role: "kept" },
      { path: ["owes"], role: "kept" },
    ]);
  });
});
