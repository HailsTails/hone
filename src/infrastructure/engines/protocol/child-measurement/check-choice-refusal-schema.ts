import { z } from "zod";

import {
  CHECK_SETTINGS_LISTINGS,
  type CheckChoiceRefusal,
  DUPLICATE_KEYS,
} from "../../../../domain/settings/check-choices.ts";
import { CONVENTION_KEYS } from "../../../../domain/settings/conventions.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

export const checkChoiceRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("unknown-check"), address: z.string() }),
  z.strictObject({ kind: z.literal("review-only-listed"), address: z.string() }),
  z.strictObject({
    kind: z.literal("engine-not-allowed"),
    address: z.string(),
    engine: z.string(),
    engines: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("duplicate-check"),
    key: z.enum(DUPLICATE_KEYS),
    address: z.string(),
    prefixedAddress: z.string(),
  }),
  z.strictObject({
    kind: z.literal("checks-run-together"),
    address: z.string(),
    others: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("check-settings-refused"),
    address: z.string(),
    listing: z.enum(CHECK_SETTINGS_LISTINGS),
  }),
  z.strictObject({
    kind: z.literal("forfeiture-override-refused"),
    address: z.string(),
    listing: z.enum(CHECK_SETTINGS_LISTINGS),
  }),
  z.strictObject({
    kind: z.literal("check-settings-differ"),
    address: z.string(),
    other: z.string(),
  }),
  z.strictObject({
    kind: z.literal("convention-undeclared"),
    address: z.string(),
    key: z.enum(CONVENTION_KEYS),
  }),
  z.strictObject({
    kind: z.literal("vendored-folder-excluded"),
    address: z.string(),
    folder: repoPathSchema,
    exclude: repoPathSchema,
  }),
]);

export const isCheckChoiceRefusalSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof checkChoiceRefusalSchema>>,
  CheckChoiceRefusal
> = true;
