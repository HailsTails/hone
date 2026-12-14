import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { repoPathBeneath, repoPathOf } from "./repo-path-of.ts";
import { isRepoPath } from "./repo-path.ts";

describe("repoPathOf", () => {
  it.each(["a.ts", "src/a.ts", "src/[id].ts", "hone-records/debt", "a..b.ts"] as const)(
    "returns %s unchanged",
    (text) => {
      const path = repoPathOf(text);

      expect(path).toBe(text);
    },
  );

  it("returns text the repo-path guard accepts", () => {
    const path = repoPathOf("src/a.ts");

    const accepted = isRepoPath(path);

    expect(accepted).toBe(true);
  });
});

describe("repoPathBeneath", () => {
  it("joins a record kind under a parent", () => {
    const parent = repoPathOf("hone-records");

    const joined = repoPathBeneath({ parent, segment: "debt" });

    expect(joined).toBe("hone-records/debt");
  });

  it("joins a rule-set name under a parent", () => {
    const parent = repoPathOf("hone-records");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");

    const joined = repoPathBeneath({ parent, segment: name.value });

    expect(joined).toBe("hone-records/acme");
  });
});
