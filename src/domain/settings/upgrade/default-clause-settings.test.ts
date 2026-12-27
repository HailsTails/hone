import { describe, expect, it } from "vitest";

import { createDefaultClauseSettings } from "./default-clause-settings.ts";

describe("createDefaultClauseSettings", () => {
  it("takes each declared key's default", () => {
    const settings = createDefaultClauseSettings({
      declarations: {
        confinedPackages: { default: [] },
        convention: { default: "camelCase", choices: ["camelCase", "snake_case"] },
      },
    });

    expect(settings).toEqual({ confinedPackages: [], convention: "camelCase" });
  });
});
