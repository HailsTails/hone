import { describe, expect, it } from "vitest";

import { mapInstallRootCauseToText } from "./install-root-cause-text.ts";

describe("mapInstallRootCauseToText", () => {
  it("names how many folders above the entry the install root sits", () => {
    const cause = { kind: "root-not-absolute", foldersAbove: 5 } as const;

    const text = mapInstallRootCauseToText({ cause });

    expect(text).toMatch(/\b5\b/u);
  });

  it("gives the path port's words when the entry is unresolved", () => {
    const cause = {
      kind: "entry-unresolved",
      detail: "Invalid URL",
    } as const;

    const text = mapInstallRootCauseToText({ cause });

    expect(text).toBe("Invalid URL");
  });
});
