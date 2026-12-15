import { describe, expect, it } from "vitest";

import { createEslintConfigLookupChoice } from "./settings-file.ts";

describe("createEslintConfigLookupChoice", () => {
  it("detects the ESLint configuration when the settings declare no lookup", () => {
    const declared = undefined;

    const choice = createEslintConfigLookupChoice({ declared });

    expect(choice).toEqual({ lookup: "detected" });
  });

  it("keeps a declared lookup as the settings wrote it", () => {
    const declared = "repository-root";

    const choice = createEslintConfigLookupChoice({ declared });

    expect(choice).toEqual({ lookup: "declared", value: "repository-root" });
  });
});
