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
      fields: ["engine-not-allowed", "loop-keyword#loops", "walker:", expect.any(String)],
    },
    {
      name: "a check the engine does not hold",
      failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      fields: ["check-missing", "loop-keyword#loops", "walker"],
    },
    {
      name: "a measurement child that did not finish",
      failure: {
        kind: "measurement-unfinished",
        failure: {
          kind: "policy-invalid",
          parserText: { kind: "parser-text", parser: "node", text: "bad executable" },
        },
      },
      fields: ["unexpected-error", expect.any(String), "bad executable"],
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
      fields: ["config-absent", "/work/shop", expect.stringContaining("hone.config.json")],
    },
    {
      name: "arguments-invalid",
      failure: { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
      fields: ["arguments-invalid", expect.stringContaining('"lint"')],
    },
    {
      name: "install-root-unresolvable",
      failure: {
        kind: "install-root-unresolvable",
        url: "file:///hone/src/hone.ts",
        cause: { kind: "root-not-absolute", foldersAbove: 2 },
      },
      fields: [
        "install-root-unresolvable",
        "file:///hone/src/hone.ts",
        expect.stringMatching(/\b2\b/u),
      ],
    },
    {
      name: "git-failed",
      failure: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
        },
      },
      fields: ["git-failed", "git ls-files: not a git repository"],
    },
    {
      name: "file-malformed",
      failure: {
        kind: "file-malformed",
        path: "hone.config.json",
        detail: { kind: "unconverted", text: "checks: expected an array" },
      },
      fields: ["file-malformed", "hone.config.json", "checks: expected an array"],
    },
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
        expect.stringContaining("@hailstails/hone"),
      ],
    },
    {
      name: "an unreadable catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        reason: {
          reason: "unreadable",
          failure: {
            kind: "file-unreadable",
            path: "node_modules/@hailstails/hone/rules/typescript/symptoms/casts.json",
            detail: { kind: "parser-text", parser: "node", text: "EACCES" },
          },
        },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        "file-unreadable",
        "node_modules/@hailstails/hone/rules/typescript/symptoms/casts.json",
        "EACCES",
      ],
    },
    {
      name: "a malformed file whose reader found a fault",
      failure: {
        kind: "file-malformed",
        path: "rules/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "check-named-twice", check: "loop-keyword#loops" }],
        },
      },
      fields: [
        "file-malformed",
        "rules/version-one-names.json",
        expect.stringContaining("loop-keyword#loops"),
      ],
    },
    {
      name: "a catalogue unread at a path that is not absolute, under the unreadable file's kind",
      failure: {
        kind: "catalogue-not-read",
        path: "rules/typescript/symptoms.json",
        reason: {
          reason: "unreadable",
          failure: {
            kind: "file-unreadable",
            path: "rules/typescript",
            detail: { kind: "path-not-absolute" },
          },
        },
      },
      fields: [
        "catalogue-not-read",
        "rules/typescript/symptoms.json",
        "file-unreadable",
        "rules/typescript",
        expect.any(String),
      ],
    },
    {
      name: "an install holding no symptom catalogue, under the unreadable file's kind",
      failure: {
        kind: "catalogue-not-read",
        path: "/install/rules",
        reason: {
          reason: "unreadable",
          failure: {
            kind: "file-unreadable",
            path: "/install/rules",
            detail: { kind: "symptom-catalogue-missing" },
          },
        },
      },
      fields: [
        "catalogue-not-read",
        "/install/rules",
        "file-unreadable",
        "/install/rules",
        expect.any(String),
      ],
    },
    {
      name: "a catalogue unreadable because its rule set needs an upgrade",
      failure: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript",
        reason: {
          reason: "unreadable",
          failure: { kind: "rule-set-not-upgraded", path: "node_modules/@hailstails/hone" },
        },
      },
      fields: [
        "catalogue-not-read",
        "node_modules/@hailstails/hone/rules/typescript",
        "rule-set-not-upgraded",
        "node_modules/@hailstails/hone:",
        expect.stringContaining(UPGRADE_COMMAND),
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
        expect.stringMatching(/\bhone\b.*\bacme\b/u),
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
        expect.any(String),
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

    expect(worded).toEqual(["symptom-unheld", expect.stringMatching(/^acme\/console-output: /u)]);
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
      expect.stringMatching(/\beslintConfigRoots\b.*\bhone\.config\.json\b/u),
    ]);
  });

  it("words file-unremovable", () => {
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const failure: SharedLoadFailure = {
      kind: "file-unremovable",
      file: file.value,
      detail: { kind: "parser-text", parser: "node", text: "EACCES" },
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(worded).toEqual(["file-unremovable", "hone.eslint.ts", expect.any(String), "EACCES"]);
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
      expect.stringMatching(
        /^eslint out-of-date: hone\.eslint\.mjs .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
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
      expect.stringMatching(
        /^eslint missing packages\/ui\/hone\.eslint\.mjs: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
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
      expect.stringMatching(
        /^engine-not-run eslint missing: hone\.eslint\.mjs .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js project --repo \/work\/shop\b/u,
      ),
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
      expect.stringContaining(UPGRADE_COMMAND),
    ]);
  });

  it("names layers and the upgrade for layers in their earlier object form", () => {
    const failure: SharedLoadFailure = {
      kind: "upgrade-needed",
      path: "hone.config.json",
      outdated: "layers-object-form",
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "upgrade-needed",
      "hone.config.json:",
      expect.stringMatching(/^layers\b.*\bhone upgrade\b/u),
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
      expect.stringContaining("hone upgrade"),
    ]);
  });

  it("names the upgrade for an item whose facts sit in its page", () => {
    const failure: SharedLoadFailure = {
      kind: "item-facts-in-page",
      path: "/work/shop/rules/typescript/symptoms/a.md",
    };

    const worded = mapSharedLoadFailureToFields({ failure, upgradeCommand: undefined });

    expect(worded).toEqual([
      "item-facts-in-page",
      "/work/shop/rules/typescript/symptoms/a.md:",
      expect.stringContaining("hone upgrade"),
    ]);
  });
});
