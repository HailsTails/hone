import { describe, expect, it } from "vitest";

import type { RuleSetsFailure } from "../../../domain/rule-set/rule-sets-failure.ts";
import { mapRuleSetsFailureToFields } from "./rule-sets-failure-fields.ts";

describe("mapRuleSetsFailureToFields", () => {
  it.each<{
    readonly name: string;
    readonly failure: RuleSetsFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "rule-set-invalid",
      failure: {
        kind: "rule-set-invalid",
        path: "/repo/acme/names.json",
        fault: { kind: "path-not-in-repository", file: "/elsewhere/names.json" },
      },
      fields: [
        "rule-set-invalid",
        "/repo/acme/names.json",
        "/elsewhere/names.json",
        expect.any(String),
      ],
    },
    {
      name: "unknown-rule-set",
      failure: { kind: "unknown-rule-set", name: "acme" },
      fields: ["unknown-rule-set", "acme"],
    },
    {
      name: "rule-sets-share-a-check",
      failure: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#loops",
        ruleSets: ["hone", "acme"],
      },
      fields: [
        "rule-sets-share-a-check",
        "loop-keyword#loops:",
        "rule sets hone and acme both hold this check, so its findings and records would be credited to the wrong one; rename the check in one of them",
      ],
    },
    {
      name: "rule-set-not-upgraded",
      failure: { kind: "rule-set-not-upgraded", path: "/work/shop/tools/acme" },
      fields: [
        "rule-set-not-upgraded",
        "/work/shop/tools/acme:",
        "this rule set is in the version 1 layout; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which rewrites it for this version, and commit what it writes",
      ],
    },
    {
      name: "rule-set-half-upgraded",
      failure: {
        kind: "rule-set-half-upgraded",
        path: "/work/shop/tools/acme",
        files: ["/work/shop/tools/acme/rules/ACME-1/discipline.json"],
      },
      fields: [
        "rule-set-half-upgraded",
        "/work/shop/tools/acme:",
        "this rule set holds both version 1 discipline files and items of this version, so an upgrade stopped part way; remove these version 1 files, or restore the rule set from version control and run the upgrade again:",
        "/work/shop/tools/acme/rules/ACME-1/discipline.json",
      ],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapRuleSetsFailureToFields({
      failure,
      upgradeCommand:
        "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop",
    });

    expect(worded).toEqual(fields);
  });

  it("names plain hone upgrade when no command could be built", () => {
    const failure: RuleSetsFailure = {
      kind: "rule-set-not-upgraded",
      path: "/work/shop/tools/acme",
    };

    const worded = mapRuleSetsFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "rule-set-not-upgraded",
      "/work/shop/tools/acme:",
      "this rule set is in the version 1 layout; run hone upgrade, which rewrites it for this version, and commit what it writes",
    ]);
  });
});
