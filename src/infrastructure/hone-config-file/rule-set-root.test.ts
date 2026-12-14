import { assert, describe, expect, it, vi } from "vitest";

import type { PathPort } from "../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { DeclaredRuleSet } from "../../domain/settings/settings-file.ts";
import { absolutePathSchema } from "../content-files/absolute-path.ts";
import { ruleSetRootOf } from "./rule-set-root.ts";

const REPO_ROOT = "/repo";

const INSTALL_ROOT = "/install";

const TEAM = ruleSetNameOf("team");

const GHOST = ruleSetNameOf("ghost");

const TEAM_FOLDER = "rules/team";

const createInFolder = (path: RepoPath): readonly DeclaredRuleSet[] => [
  { name: TEAM, location: { location: "folder", path } },
];

const AT_ROOT: readonly DeclaredRuleSet[] = [{ name: TEAM, location: { location: "repo-root" } }];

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
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: TOOL_RULE_SET,
      ruleSets: createInFolder(teamFolder.value),
      repoRoot,
      installRoot,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: "/install",
    });
  });

  it("roots a rule set declared at the repository root at the repository root", () => {
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;

    const root = ruleSetRootOf({
      ruleSet: { name: TEAM },
      ruleSets: AT_ROOT,
      repoRoot,
      installRoot,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: "/repo",
    });
  });

  it("roots a rule set declared in a folder at that folder resolved", () => {
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: TEAM },
      ruleSets: createInFolder(teamFolder.value),
      repoRoot,
      installRoot,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: "/repo/rules/team",
    });
  });

  it("is unknown-rule-set for a named rule set the settings do not declare", () => {
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: GHOST },
      ruleSets: createInFolder(teamFolder.value),
      repoRoot,
      installRoot,
      path: pathResolving({ to: "/repo/rules/team" }),
    });

    expect(root).toEqual({
      outcome: "failed",
      error: { kind: "unknown-rule-set", name: "ghost" },
    });
  });

  it("is rule-set-invalid at the joined directory when the folder resolves to no absolute path", () => {
    const roots = everyOk({
      entries: [REPO_ROOT, INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const teamFolder = createRepoPath(TEAM_FOLDER);
    assert(teamFolder.outcome === "ok");

    const root = ruleSetRootOf({
      ruleSet: { name: TEAM },
      ruleSets: createInFolder(teamFolder.value),
      repoRoot,
      installRoot,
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
