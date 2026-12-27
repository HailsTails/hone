import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../content-files/document-fields.ts";
import { whyChainDraftSchema } from "./why-chain.ts";

const WHY = { why: "Why is it cast?", because: "The parse gives unknown.", evidence: "src/a.ts:3" };

const DRAFT = {
  whys: [WHY],
  rootCause: "The parse gives unknown.",
  rootEvidence: "src/a.ts:3 today",
  readback: "The parse gives unknown, therefore it is cast.",
  owner: "Helen",
};

describe("whyChainDraftSchema", () => {
  it("reads each part", () => {
    const draft = readDocumentFields({ schema: whyChainDraftSchema, document: DRAFT });

    expect(draft).toEqual({ outcome: "ok", value: DRAFT });
  });

  it("leaves out each part that is no text, for the chain itself to find missing", () => {
    const draft = readDocumentFields({
      schema: whyChainDraftSchema,
      document: { ...DRAFT, whys: [7, { ...WHY, because: 7 }], rootCause: 7, owner: null },
    });

    expect(draft).toEqual({
      outcome: "ok",
      value: {
        whys: [{}, { why: WHY.why, because: undefined, evidence: WHY.evidence }],
        rootCause: undefined,
        rootEvidence: "src/a.ts:3 today",
        readback: DRAFT.readback,
        owner: undefined,
      },
    });
  });

  it("leaves out whys that are no list", () => {
    const draft = readDocumentFields({
      schema: whyChainDraftSchema,
      document: { ...DRAFT, whys: "five whys" },
    });

    expect(draft).toEqual({ outcome: "ok", value: { ...DRAFT, whys: undefined } });
  });
});
