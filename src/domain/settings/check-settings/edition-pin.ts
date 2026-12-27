import type { ReadonlyJsonValue } from "../../json-values/json-value.ts";
import type { JsonSettingValues } from "./json-setting-values.ts";

export const RESERVED_EDITION_SETTING = "edition";

export type EditionPin = {
  readonly pin: ReadonlyJsonValue | undefined;
  readonly rest: JsonSettingValues | undefined;
};

export const editionPinOf = (request: {
  readonly given: JsonSettingValues | undefined;
}): EditionPin => {
  if (request.given === undefined || !Object.hasOwn(request.given, RESERVED_EDITION_SETTING)) {
    return { pin: undefined, rest: request.given };
  }
  const { [RESERVED_EDITION_SETTING]: pin, ...rest } = request.given;
  return { pin, rest: Object.keys(rest).length === 0 ? undefined : rest };
};
