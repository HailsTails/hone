import { assert, describe, expect, it, vi } from "vitest";

import type { PathPort } from "../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../domain/rule-set/identifier-types.ts";
import type { DeclaredRuleSet } from "../../domain/settings/settings-file.ts";
import { absolutePathSchema } from "../content-files/absolute-path.ts";
import { ruleSetRootOf } from "./rule-set-root.ts";

const REPO_ROOT = "/repo";

const INSTALL_ROOT = "/install";

const TEAM_FOLDER = "rules/team";

const createInFolder = (request: {
  readonly team: RuleSetName;
  readonly path: RepoPath;
}): readonly DeclaredRuleSet[] => [
  { name: request.team, location: { location: "folder", path: request.path } },
];

const createAtRoot = (request: { readonly team: RuleSetName }): readonly DeclaredRuleSet[] => [
  { name: request.team, location: { location: "repo-root" } },
];

const pathResolving = (request: { readonly to: string }): Pick<PathPort, "join" | "resolve"> => ({
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/rules/team"),
  resolve: vi
    .fn<PathPort["resolve"]>()
    .mockReturnValue({ outcome: "ok", value: absolutePathSchema.parse(request.to) }),
});

const pathNotResolving: Pick<PathPort, "join" | "resolve"> = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/rules/team"),
  resolve: vi.fn<PathPort["resolve"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "working-directory-unusable", path: "/repo/rules/team" },
  }),
};

describe("ruleSetRootOf", () => {
  it("roots the tool's own rule set at the install root", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: TOOL_RULE_SET,
      ruleSets: createInFolder({ team: team.value, path: teamFolder.value }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: "/install",
    });
  });

  it("roots a rule set declared at the repository root at the repository root", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: team.value },
      ruleSets: createAtRoot({ team: team.value }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: "/repo",
    });
  });

  it("roots a rule set declared in a folder at that folder resolved", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: team.value },
      ruleSets: createInFolder({ team: team.value, path: teamFolder.value }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: "/repo/rules/team",
    });
  });

  it("is unknown-rule-set for a named rule set the settings do not declare", () => {
    const ghost = createRuleSetName("ghost");
    assert(ghost.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: ghost.value },
      ruleSets: createInFolder({ team: team.value, path: teamFolder.value }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "failed",
      error: { kind: "unknown-rule-set", name: "ghost" },
    });
  });

  it("is rule-set-invalid at the joined directory when the folder resolves to no absolute path", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: team.value },
      ruleSets: createInFolder({ team: team.value, path: teamFolder.value }),
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      path: pathNotResolving,
    });

    expect(root).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: "/repo/rules/team",
        detail: "the directory of rule set team resolves to no absolute path",
      },
    });
  });
});
