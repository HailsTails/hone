import { describe, expect, it } from "vitest";

import { createDefaultFileTextPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { createDisableInspectionSegments } from "./disable-inspection.ts";

describe("createDisableInspectionSegments", () => {
  it("locates the disable-inspection config in the Oxlint runner's toolchain folder under the install", () => {
    const install = { installRoot: "/install" };

    const segments = createDisableInspectionSegments(install);

    expect(segments).toEqual([
      "/install",
      "src",
      "infrastructure",
      "engines",
      "oxlint",
      "runner",
      "toolchain",
      "disable-inspection.json",
    ]);
  });

  it("names the config this install ships", () => {
    const path = createDefaultPathPort({});
    const installRoot = path.join({ segments: [import.meta.dirname, "../../../../../.."] });
    const segments = createDisableInspectionSegments({ installRoot });
    const config = path.join({ segments });

    const presence = createDefaultFileTextPort({}).exists({ path: config });

    expect(presence).toBe("present");
  });
});
