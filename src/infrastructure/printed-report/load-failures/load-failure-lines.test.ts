import { assert, describe, expect, it } from "vitest";

import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapRunLoadFailureToLines } from "./load-failure-lines.ts";

const UPGRADE_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop";

describe("mapRunLoadFailureToLines, one failure", () => {
  it.each<{
    readonly name: string;
    readonly failure: RunLoadFailure;
    readonly line: RegExp;
  }>([
    {
      name: "a refused base",
      failure: {
        context: "change",
        failure: { kind: "default-branch-unreadable", remote: "origin" },
      },
      line: /^load failure: default-branch-unreadable refs\/remotes\/origin\/HEAD .*\bgit remote set-head origin --auto\b/u,
    },
    {
      name: "a repository failure",
      failure: {
        context: "repository",
        failure: {
          kind: "git-failed",
          detail: {
            kind: "git-failed",
            command: "git ls-files",
            fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
          },
        },
      },
      line: /^load failure: git-failed git ls-files: not a git repository$/u,
    },
    {
      name: "a content file failure naming the upgrade command",
      failure: {
        context: "files",
        failure: { kind: "item-facts-in-page", path: "/work/shop/rules/typescript/symptoms/a.md" },
      },
      line: /^load failure: item-facts-in-page \/work\/shop\/rules\/typescript\/symptoms\/a\.md: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js upgrade --repo \/work\/shop\b/u,
    },
    {
      name: "a measurement fault",
      failure: {
        context: "measurement",
        failure: {
          kind: "measurement-tree-unparseable",
          detail: { kind: "parser-text", parser: "json", text: "Unexpected token q" },
        },
      },
      line: /^load failure: arguments-invalid the tree is not JSON: Unexpected token q$/u,
    },
    {
      name: "a version 1 selection failure",
      failure: {
        context: "version-one",
        failure: { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
      },
      line: /^load failure: check-missing loop-keyword#loops walker$/u,
    },
    {
      name: "a settings failure",
      failure: {
        context: "settings",
        failure: { kind: "unknown-check", address: "claimed-type#casts" },
      },
      line: /^load failure: unknown-check claimed-type#casts$/u,
    },
    {
      name: "a settings failure naming the upgrade command",
      failure: {
        context: "settings",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
      line: /^load failure: upgrade-needed disciplines\.json: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js upgrade --repo \/work\/shop\b/u,
    },
    {
      name: "a rule sets failure naming the upgrade command",
      failure: {
        context: "rule-sets",
        failure: { kind: "rule-set-not-upgraded", path: "/work/shop/tools/acme" },
      },
      line: /^load failure: rule-set-not-upgraded \/work\/shop\/tools\/acme: .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js upgrade --repo \/work\/shop\b/u,
    },
    {
      name: "a catalogue failure naming the upgrade command",
      failure: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "/work/shop/node_modules/@hailstails/hone/rules/typescript",
          reason: {
            reason: "unreadable",
            failure: { kind: "rule-set-not-upgraded", path: "/work/shop/tools/acme" },
          },
        },
      },
      line: /^load failure: catalogue-not-read \/work\/shop\/node_modules\/@hailstails\/hone\/rules\/typescript rule-set-not-upgraded .*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js upgrade --repo \/work\/shop\b/u,
    },
  ])("prints $name", ({ failure, line }) => {
    const printed = mapRunLoadFailureToLines({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toEqual([expect.stringMatching(line)]);
  });

  it("prints a records failure", () => {
    const file = createRepoPath("hone-records/debt/claimed type.json");
    assert(file.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: file.value }],
      },
    };

    const printed = mapRunLoadFailureToLines({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toEqual([
      'load failure: records-refused "hone-records/debt/claimed type.json" not-a-records-file',
    ]);
  });

  it("prints an engines failure, its detail put on one line", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "walker",
        failures: [{ kind: "file-unparseable", file: file.value, detail: "line 1\nline 2" }],
      },
    };

    const printed = mapRunLoadFailureToLines({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toEqual([
      "load failure: engine-failed walker file-unparseable src/a.ts line 1\\nline 2",
    ]);
  });
});

describe("mapRunLoadFailureToLines", () => {
  it("gives each failure of an engine-failed its own load failure line", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          { kind: "file-unparseable", file: file.value, detail: "unexpected token" },
        ],
      },
    };

    const printed = mapRunLoadFailureToLines({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toEqual([
      "load failure: engine-failed eslint tool-failed the parser crashed",
      "load failure: engine-failed eslint file-unparseable src/a.ts unexpected token",
    ]);
  });
});
