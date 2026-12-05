import { describe, expect, it } from "vitest";

import type { SharedLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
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
        "no-new-findings holds debt to its count at the landing commit; give --base-revision the full SHA of the commit this change lands on, such as git merge-base HEAD origin/main",
      ],
    },
    {
      name: "base-required",
      failure: { kind: "base-required" },
      fields: [
        "base-required",
        "give --base-revision or --target, or set target in hone.config.json",
      ],
    },
    {
      name: "target-unreadable",
      failure: { kind: "target-unreadable", target: "origin/main" },
      fields: [
        "target-unreadable",
        "origin/main",
        "is not a commit in this clone; fetch it, and for a remote's default branch run git remote set-head <remote> --auto",
      ],
    },
    {
      name: "target-without-merge-base",
      failure: { kind: "target-without-merge-base", target: "origin/main" },
      fields: [
        "target-without-merge-base",
        "origin/main",
        "shares no history with HEAD in this clone; in a shallow clone, run git fetch --unshallow <remote>",
      ],
    },
    {
      name: "base-revision-outside-history",
      failure: { kind: "base-revision-outside-history", revision: "origin/release" },
      fields: [
        "base-revision-outside-history",
        "origin/release",
        "is not in this branch's history; give --target origin/release to measure from where this branch leaves it",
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
      name: "config-root-untracked",
      failure: { kind: "config-root-untracked", root: repoPathOf("packages/gone") },
      fields: [
        "config-root-untracked",
        "packages/gone:",
        "an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in hone.config.json",
      ],
    },
    {
      name: "symptom-unheld",
      failure: {
        kind: "symptom-unheld",
        symptom: { ruleSet: { name: ruleSetNameOf("acme") }, name: "console-output" },
      },
      fields: [
        "symptom-unheld",
        "acme/console-output: the catalogue and the records disagree, since a check, sighting or record names this symptom and no catalogue holds it",
      ],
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
        "this rule set holds both version 1 discipline files and version 2 items, so an upgrade stopped part way; remove these version 1 files, or restore the rule set from version control and run the upgrade again:",
        "/work/shop/tools/acme/rules/ACME-1/discipline.json",
      ],
    },
    {
      name: "file-unremovable",
      failure: { kind: "file-unremovable", file: repoPathOf("hone.eslint.ts"), detail: "EACCES" },
      fields: [
        "file-unremovable",
        "hone.eslint.ts",
        "could not remove the projection file:",
        "EACCES",
      ],
    },
    {
      name: "an out-of-date projection",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "projection",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: repoPathOf("hone.eslint.mjs"),
        },
        projectCommand: PROJECT_COMMAND,
      },
      fields: [
        "projection-stale",
        `eslint out-of-date: hone.eslint.mjs differs from what hone project writes now; run ${PROJECT_COMMAND} and commit every file it writes`,
      ],
    },
    {
      name: "a missing slice",
      failure: {
        kind: "projection-stale",
        problem: {
          scope: "slice",
          engine: { name: "eslint" },
          state: "missing",
          file: repoPathOf("packages/ui/hone.eslint.mjs"),
        },
        projectCommand: PROJECT_COMMAND,
      },
      fields: [
        "projection-stale",
        `eslint missing packages/ui/hone.eslint.mjs: that slice is not written; run ${PROJECT_COMMAND} and commit every file it writes`,
      ],
    },
    {
      name: "a projection of an engine that did not run",
      failure: {
        kind: "projection-stale",
        problem: {
          kind: "engine-not-run",
          engine: { name: "eslint" },
          projection: "missing",
          file: repoPathOf("hone.eslint.mjs"),
        },
        projectCommand: PROJECT_COMMAND,
      },
      fields: [
        "projection-stale",
        `engine-not-run eslint missing: hone.eslint.mjs is not written; run ${PROJECT_COMMAND} and commit every file it writes`,
      ],
    },
  ])("words $name", ({ failure, fields }) => {
    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual(fields);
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
      "this is a version 1 file; run node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop, which rewrites every version 1 file as version 2, and commit what it writes",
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
      "this rule set is in the version 1 layout; run hone upgrade, which rewrites it as version 2, and commit what it writes",
    ]);
  });
});
