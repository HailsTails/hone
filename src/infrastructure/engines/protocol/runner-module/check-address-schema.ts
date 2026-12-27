import { z } from "zod";

import { isCheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import { createBrandedTextSchema } from "../../../content-files/branded-schema.ts";

export const checkAddressSchema = createBrandedTextSchema({
  text: z.string(),
  isBranded: isCheckAddressText,
  form: "check-address",
});
