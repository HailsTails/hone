import { describe, expect, it } from "vitest";

import { OUTDATED_FORMS } from "./settings-file-failure.ts";

describe("OUTDATED_FORMS", () => {
  it("names each earlier form of the settings that an upgrade rewrites", () => {
    expect(OUTDATED_FORMS).toEqual(["version-one-file", "layers-object-form"]);
  });
});
