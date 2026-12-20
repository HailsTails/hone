import { describe, expect, it } from "vitest";

import { ESLINT_CONFIG_LOOKUPS } from "../../../domain/settings/eslint-config-lookup.ts";
import { eslintConfigLookupSchema } from "./eslint-config-lookup.ts";

describe("eslintConfigLookupSchema", () => {
  it.each(ESLINT_CONFIG_LOOKUPS)("accepts %s", (lookup) => {
    const parsed = eslintConfigLookupSchema.safeParse(lookup);

    expect(parsed).toEqual({ success: true, data: lookup });
  });

  it.each(["anywhere", "", "Nearest-To-File"])("refuses %j", (lookup) => {
    const parsed = eslintConfigLookupSchema.safeParse(lookup);

    expect(parsed.success).toBe(false);
  });
});
