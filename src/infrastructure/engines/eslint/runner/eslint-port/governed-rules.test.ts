import { describe, expect, it } from "vitest";

import { createEnabledRuleEntry } from "./governed-rules.ts";

describe("createEnabledRuleEntry", () => {
  it("turns a rule with no options on as a bare error", () => {
    const entry = createEnabledRuleEntry({ options: [] });

    expect(entry).toBe("error");
  });

  it("turns a rule with options on as an error entry followed by those options", () => {
    const options = [{ max: 2 }, "strict"];

    const entry = createEnabledRuleEntry({ options });

    expect(entry).toEqual(["error", { max: 2 }, "strict"]);
  });
});
