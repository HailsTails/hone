import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createItemRoot } from "./item-root.ts";

describe("createItemRoot", () => {
  it("is the folder a rule set keeps its items in", () => {
    const ruleSetRoot = createAbsoluteRoot("/repo/acme");
    assert(ruleSetRoot.outcome === "ok");

    const itemRoot = createItemRoot({ ruleSetRoot: ruleSetRoot.value });

    expect(itemRoot).toBe("/repo/acme/rules");
  });

  it("follows the separators of the rule set's own root", () => {
    const ruleSetRoot = createAbsoluteRoot("C:\\work\\acme");
    assert(ruleSetRoot.outcome === "ok");

    const itemRoot = createItemRoot({ ruleSetRoot: ruleSetRoot.value });

    expect(itemRoot).toBe("C:\\work\\acme\\rules");
  });
});
