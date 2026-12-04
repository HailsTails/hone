import { describe, expect, it } from "vitest";

import { eslintConfigLookupOf } from "./settings-file.ts";

describe("eslintConfigLookupOf", () => {
  it("detects the ESLint configuration when the settings declare no lookup", () => {
    const declared = undefined;

    const choice = eslintConfigLookupOf({ declared });

    expect(choice).toEqual({ lookup: "detected" });
  });

  it("keeps a declared lookup as the settings wrote it", () => {
    const declared = "repository-root";

    const choice = eslintConfigLookupOf({ declared });

    expect(choice).toEqual({ lookup: "declared", value: "repository-root" });
  });
});
