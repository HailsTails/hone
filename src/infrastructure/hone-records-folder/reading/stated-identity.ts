import type { StatedIdentity } from "../../../domain/records/hone-records/hone-record.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { statedIdentitySchema } from "../records-wire.ts";

export const readStatedIdentity = (request: {
  readonly entry: ReadonlyJsonValue;
}): StatedIdentity => {
  const read = statedIdentitySchema.safeParse(request.entry);
  return read.success ? read.data : {};
};
