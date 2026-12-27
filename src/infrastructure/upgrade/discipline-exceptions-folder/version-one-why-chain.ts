import { z } from "zod";

import { createWhyChain } from "../../../domain/records/create-why-chain.ts";
import type { RecordFault } from "../../../domain/records/hone-records/hone-record.ts";
import { createLegacyWhyChain } from "../../../domain/records/upgrade/discipline-exceptions/create-legacy-why-chain.ts";
import type {
  LegacyWhyChain,
  VersionOneWhyChain,
} from "../../../domain/records/upgrade/discipline-exceptions/version-one-why-chain.ts";
import type { Result } from "../../../domain/result.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { whyChainDraftSchema } from "../../hone-records-folder/why-chain.ts";

const legacyWhyChainDraftSchema = whyChainDraftSchema.omit({ rootEvidence: true, readback: true });

const versionOneWhyChainDraftSchema = whyChainDraftSchema
  .omit({ rootEvidence: true })
  .extend({ rootCheck: whyChainDraftSchema.shape.rootEvidence });

export const readLegacyWhyChain = (request: {
  readonly whyChain: unknown;
}): Result<LegacyWhyChain, readonly RecordFault[]> => {
  const fields = readDocumentFields({
    schema: z.object({ whyChain: legacyWhyChainDraftSchema }),
    document: request,
  });
  return fields.outcome === "ok" ? createLegacyWhyChain({ draft: fields.value.whyChain }) : fields;
};

export const readVersionOneWhyChain = (request: {
  readonly whyChain: unknown;
}): Result<VersionOneWhyChain, readonly RecordFault[]> => {
  const fields = readDocumentFields({
    schema: z.object({ whyChain: versionOneWhyChainDraftSchema }),
    document: request,
  });
  if (fields.outcome === "failed") {
    return fields;
  }
  const { rootCheck, ...draft } = fields.value.whyChain;
  const chain = createWhyChain({ draft: { ...draft, rootEvidence: rootCheck } });
  if (chain.outcome === "failed") {
    return chain;
  }
  const { rootEvidence, ...read } = chain.value;
  return { outcome: "ok", value: { ...read, rootCheck: rootEvidence } };
};
