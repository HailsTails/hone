import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../content-files/document-fields.ts";
import {
  legacyWhyChainDraftSchema,
  versionOneWhyChainDraftSchema,
  whyChainDraftSchema,
} from "./why-chain.ts";

const WHY = { why: "Why is it cast?", because: "The parse gives unknown.", evidence: "src/a.ts:3" };

const LEGACY_DRAFT = { whys: [WHY], rootCause: "The parse gives unknown.", owner: "Helen" };

const READBACK = "The parse gives unknown, therefore it is cast.";

const VERSION_ONE_DRAFT = { ...LEGACY_DRAFT, rootCheck: "src/a.ts:3 today", readback: READBACK };

const DRAFT = { ...LEGACY_DRAFT, rootEvidence: "src/a.ts:3 today", readback: READBACK };

describe("the drafts of a why chain", () => {
  it.each([
    { version: "a legacy chain", schema: legacyWhyChainDraftSchema, document: LEGACY_DRAFT },
    {
      version: "a version 1 chain",
      schema: versionOneWhyChainDraftSchema,
      document: VERSION_ONE_DRAFT,
    },
    { version: "a version 2 chain", schema: whyChainDraftSchema, document: DRAFT },
  ])("reads each part of $version", ({ schema, document }) => {
    const draft = readDocumentFields({ schema, document });

    expect(draft).toEqual({ outcome: "ok", value: document });
  });
});

describe("whyChainDraftSchema", () => {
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
        readback: READBACK,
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
