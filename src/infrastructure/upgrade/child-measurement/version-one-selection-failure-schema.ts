import { z } from "zod";

import type { VersionOneSelectionFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { engineIdSchema } from "../../hone-config-file/identifiers.ts";

export const versionOneSelectionFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("mechanism-not-allowed"),
    address: z.string(),
    mechanism: engineIdSchema,
  }),
  z.strictObject({
    kind: z.literal("piece-missing"),
    address: z.string(),
    mechanism: engineIdSchema,
  }),
]);

export const isVersionOneSelectionFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof versionOneSelectionFailureSchema>>,
  VersionOneSelectionFailure
> = true;
