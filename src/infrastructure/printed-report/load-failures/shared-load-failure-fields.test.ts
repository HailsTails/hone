import { assert, describe, expect, it } from "vitest";

import type { SharedLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { mapSharedLoadFailureToFields } from "./shared-load-failure-fields.ts";

const UPGRADE_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop";

const PROJECT_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop";

describe("mapSharedLoadFailureToFields, failures worded under another kind", () => {
  it.each<{
    readonly name: string;
    readonly failure: SharedLoadFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "an engine the rule set does not run the check on",
      failure: {
        kind: "mechanism-not-allowed",
        address: "loop-keyword#loops",
        mechanism: "walker",
      },
      fields: [
        "engine-not-allowed",
        "loop-keyword#loops",
        "walker:",
        "the rule set does not run that check on that engine, though its catalogue says it does; list the check with an engine its rule set runs it on, or correct the rule set",
      ],
    },
    {
      name: "a check the engine does not hold",
      failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      fields: ["check-missing", "loop-keyword#loops", "walker"],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual(fields);
  });
});

describe("mapSharedLoadFailureToFields, failures worded under their own kind", () => {
  it.each<{
    readonly name: string;
    readonly failure: SharedLoadFailure;
    readonly fields: readonly string[];
  }>([
    {
      name: "config-absent",
      failure: { kind: "config-absent", repo: "/work/shop" },
      fields: [
        "config-absent",
        "/work/shop",
        "holds no hone.config.json; give the folder that holds it, usually the repository root",
      ],
    },
    {
      name: "landing-revision-required",
      failure: { kind: "landing-revision-required" },
      fields: [
        "landing-revision-required",
        "no-new-findings holds debt to its count at the landing commit; give --target the branch this change lands on, such as origin/main, in place of any --base-revision",
      ],
    },
    {
      name: "arguments-invalid",
      failure: { kind: "arguments-invalid", detail: "--repo needs a value" },
      fields: ["arguments-invalid", "--repo needs a value"],
    },
    {
      name: "file-malformed",
      failure: {
        kind: "file-malformed",
        path: "hone.config.json",
        detail: "checks: expected an array",
      },
      fields: ["file-malformed", "hone.config.json", "checks: expected an array"],
    },
    {
      name: "unsupported-version",
      failure: { kind: "unsupported-version", path: "rules/CD-1/discipline.json", found: 3 },
      fields: ["unsupported-version", "rules/CD-1/discipline.json", "3"],
    },
    {
      name: "an absent catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        reason: { reason: "absent" },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript/symptoms.json:",
        "the symptom catalogue is missing from this install; reinstall @hailstails/hone",
      ],
    },
    {
      name: "an unreadable catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        reason: { reason: "unreadable", detail: "symptoms is not an array" },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        "symptoms is not an array",
      ],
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
    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual(fields);
  });

  it("words symptom-unheld", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "symptom-unheld",
      symptom: { ruleSet: { name: acme.value }, name: "console-output" },
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual([
      "symptom-unheld",
      "acme/console-output: the catalogue and the records disagree, since a check, sighting or record names this symptom and no catalogue holds it",
    ]);
  });
});

describe("mapSharedLoadFailureToFields, failures that name a repository path", () => {
  it("words config-root-untracked", () => {
    const root = createRepoPath("packages/gone");
    assert(root.outcome === "ok");
    const failure: SharedLoadFailure = { kind: "config-root-untracked", root: root.value };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual([
      "config-root-untracked",
      "packages/gone:",
      "an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in hone.config.json",
    ]);
  });

  it("words file-unremovable", () => {
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "file-unremovable",
      file: file.value,
      detail: "EACCES",
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual([
      "file-unremovable",
      "hone.eslint.ts",
      "could not remove the projection file:",
      "EACCES",
    ]);
  });

  it("words an out-of-date projection", () => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "projection-stale",
      problem: {
        scope: "projection",
        engine: { name: "eslint" },
        state: "out-of-date",
        file: file.value,
      },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual([
      "projection-stale",
      `eslint out-of-date: hone.eslint.mjs differs from what hone project writes now; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    ]);
  });

  it("words a missing slice", () => {
    const file = createRepoPath("packages/ui/hone.eslint.mjs");
    assert(file.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "projection-stale",
      problem: { scope: "slice", engine: { name: "eslint" }, state: "missing", file: file.value },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual([
      "projection-stale",
      `eslint missing packages/ui/hone.eslint.mjs: that slice is not written; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    ]);
  });

  it("words a projection of an engine that did not run", () => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "projection-stale",
      problem: {
        kind: "engine-not-run",
        engine: { name: "eslint" },
        projection: "missing",
        file: file.value,
      },
      projectCommand: PROJECT_COMMAND,
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual([
      "projection-stale",
      `engine-not-run eslint missing: hone.eslint.mjs is not written; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes`,
    ]);
  });
});

describe("mapSharedLoadFailureToFields, a version 1 file that needs the upgrade", () => {
  it("names the upgrade command it is given", () => {
    const failure: SharedLoadFailure = {
      kind: "upgrade-needed",
      path: "disciplines.json",
      outdated: "version-one-file",
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual([
      "upgrade-needed",
      "disciplines.json:",
      "this is a version 1 file; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which rewrites every version 1 file for this version, and commit what it writes",
    ]);
  });

  it("says layers in their earlier object form need the upgrade", () => {
    const failure: SharedLoadFailure = {
      kind: "upgrade-needed",
      path: "hone.config.json",
      outdated: "layers-object-form",
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "upgrade-needed",
      "hone.config.json:",
      "layers is in its earlier form, an object of three folder lists; run hone upgrade, which rewrites it as an ordered list of named layers, and commit what it writes",
    ]);
  });

  it("names plain hone upgrade when no command could be built", () => {
    const failure: SharedLoadFailure = {
      kind: "rule-set-not-upgraded",
      path: "/work/shop/tools/acme",
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "rule-set-not-upgraded",
      "/work/shop/tools/acme:",
      "this rule set is in the version 1 layout; run hone upgrade, which rewrites it for this version, and commit what it writes",
    ]);
  });

  it("says an item whose facts sit in its page needs the upgrade", () => {
    const failure: SharedLoadFailure = {
      kind: "item-facts-in-page",
      path: "/work/shop/rules/typescript/symptoms/a.md",
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "item-facts-in-page",
      "/work/shop/rules/typescript/symptoms/a.md:",
      "this item holds its facts in a fenced json block, the layout before 3.0; run hone upgrade, which moves them into a .json file beside the page, and commit what it writes",
    ]);
  });
});
