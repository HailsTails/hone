import { z } from "zod";

import { eslintConfigLookupSchema } from "../../eslint-config-lookup.ts";

export {
  packageJsonSchema,
  type PackageJson,
} from "../../../package-scripts/package-script-scanner.ts";

export const suppressionsFileSchema = z.record(
  z.string(),
  z.record(z.string(), z.looseObject({ count: z.number() })),
);

export type SuppressionsFile = z.infer<typeof suppressionsFileSchema>;

export const eslintVersionFileSchema = z.looseObject({ version: z.string() });

export const selectionLookupSchema = z.looseObject({
  eslintConfigLookup: eslintConfigLookupSchema.optional(),
});
