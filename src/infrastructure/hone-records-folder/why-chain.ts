import { z } from "zod";

const draftedTextSchema = z.string().optional().catch(undefined);

const whyDraftSchema = z
  .object({ why: draftedTextSchema, because: draftedTextSchema, evidence: draftedTextSchema })
  .catch({});

export const whyChainDraftSchema = z.object({
  whys: z.array(whyDraftSchema).optional().catch(undefined),
  rootCause: draftedTextSchema,
  rootEvidence: draftedTextSchema,
  readback: draftedTextSchema,
  owner: draftedTextSchema,
});
