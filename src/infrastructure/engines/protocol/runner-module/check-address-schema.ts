import { z } from "zod";

import { isCheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";

export const checkAddressSchema = z
  .string()
  .refine(isCheckAddressText, { error: "expected a symptom and check address" });
