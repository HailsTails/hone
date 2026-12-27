import { z } from "zod";

import type { Result } from "../../../domain/result.ts";
import type { SourceCaseFault } from "../../../domain/rule-set/source-case-fault.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import {
  allowCaseSchema,
  flagCaseSchema,
  mapDocumentToLayersFaults,
} from "../../content-files/rule-sets/rule-set-documents.ts";

const clauseCasesSchema = z.object({
  flag: z.array(flagCaseSchema).min(1),
  allow: z.array(allowCaseSchema).min(1),
});

export const readClauseCases = (request: {
  readonly document: unknown;
}): Result<z.output<typeof clauseCasesSchema>, readonly SourceCaseFault[]> => {
  const layersFaults = mapDocumentToLayersFaults(request);
  const cases = readDocumentFields({ schema: clauseCasesSchema, document: request.document });
  if (cases.outcome === "failed") {
    return { outcome: "failed", error: [...cases.error, ...layersFaults] };
  }
  return layersFaults.length > 0 ? { outcome: "failed", error: layersFaults } : cases;
};
