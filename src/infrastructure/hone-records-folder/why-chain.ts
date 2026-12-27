import { z } from "zod";

const draftedTextSchema = z.string().optional().catch(undefined);

const whyDraftSchema = z
  .object({ why: draftedTextSchema, because: draftedTextSchema, evidence: draftedTextSchema })
  .catch({});

export const legacyWhyChainDraftSchema = z.object({
  whys: z.array(whyDraftSchema).optional().catch(undefined),
  rootCause: draftedTextSchema,
  owner: draftedTextSchema,
});

export const versionOneWhyChainDraftSchema = legacyWhyChainDraftSchema.extend({
  rootCheck: draftedTextSchema,
  readback: draftedTextSchema,
});

export const whyChainDraftSchema = legacyWhyChainDraftSchema.extend({
  rootEvidence: draftedTextSchema,
  readback: draftedTextSchema,
});
