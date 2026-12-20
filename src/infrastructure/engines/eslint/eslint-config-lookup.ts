import { z } from "zod";

import {
  ESLINT_CONFIG_LOOKUPS,
  type EslintConfigLookup,
} from "../../../domain/settings/eslint-config-lookup.ts";
import type { Equal } from "../protocol/runner-module/type-equality.ts";

export const eslintConfigLookupSchema = z.enum(ESLINT_CONFIG_LOOKUPS);

export const isEslintConfigLookupSchemaEqual: Equal<
  z.infer<typeof eslintConfigLookupSchema>,
  EslintConfigLookup
> = true;
