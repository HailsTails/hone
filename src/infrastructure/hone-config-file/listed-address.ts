import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import { type ListedAddress, listedAddressOf } from "../../domain/settings/listed-address.ts";

const ADDRESS_FORM: TextForm = "listed-address";

export const listedAddressTextSchema = z.stringFormat<TextForm>(
  ADDRESS_FORM,
  (text) => listedAddressOf({ text }) !== undefined,
);

export const listedAddressSchema = z.string().transform((text, context): ListedAddress => {
  const address = listedAddressOf({ text });
  if (address === undefined) {
    context.addIssue({ code: "invalid_format", format: ADDRESS_FORM, input: text });
    return z.NEVER;
  }
  return address;
});
