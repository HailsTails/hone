import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { createRepoPathBeneath } from "./repo-path-beneath.ts";
import { createRepoPath } from "./repo-path.ts";

describe("createRepoPathBeneath", () => {
  it("joins a record kind under a parent", () => {
    const parent = createRepoPath("hone-records");
    assert(parent.outcome === "ok");

    const joined = createRepoPathBeneath({ parent: parent.value, segment: "debt" });

    expect(joined).toBe("hone-records/debt");
  });

  it("joins a rule set name under a parent", () => {
    const parent = createRepoPath("config/records");
    assert(parent.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const joined = createRepoPathBeneath({ parent: parent.value, segment: acme.value });

    expect(joined).toBe("config/records/acme");
  });
});
