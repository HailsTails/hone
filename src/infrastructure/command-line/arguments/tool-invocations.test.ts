import { describe, expect, it } from "vitest";

import { createPathPort } from "../../node/path-port.ts";
import {
  createRepositoryCommand,
  createPruneCommand,
  createRemedyLocation,
  createUpgradeRemedy,
} from "./tool-invocations.ts";

describe("createUpgradeRemedy", () => {
  it("names the current folder in the installed upgrade command when --repo is omitted", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

    const remedy = createUpgradeRemedy({ path, invocation: "installed-hone", arguments: [] });

    expect(remedy).toBe("npm exec --no -- hone upgrade --repo .");
  });
});

describe("repository remedies", () => {
  it("uses the checkout script and keeps the installed package target", () => {
    const remedies = [
      createRepositoryCommand({ invocation: "hone-checkout", repo: ".", subcommand: "project" }),
      createRepositoryCommand({
        invocation: "installed-hone",
        repo: "packages/service",
        subcommand: "upgrade",
      }),
    ];

    expect(remedies).toEqual([
      "corepack pnpm run project",
      "npm exec --no -- hone upgrade --repo packages/service",
    ]);
  });
});

describe("createPruneCommand", () => {
  it("passes no-new-findings and its pinned base on to prune", () => {
    const command = createPruneCommand({
      invocation: "installed-hone",
      repo: ".",
      base: { kind: "commit", revision: "pinned" },
      forfeiture: "no-new-findings",
    });

    expect(command).toBe(
      "npm exec --no -- hone prune-debt --repo . --base-revision pinned --forfeiture no-new-findings",
    );
  });

  it("quotes a base revision that holds a space", () => {
    const command = createPruneCommand({
      invocation: "installed-hone",
      repo: ".",
      base: { kind: "commit", revision: "origin/main@{1 day ago}" },
      forfeiture: "this-run",
    });

    expect(command).toBe(
      'npm exec --no -- hone prune-debt --repo . --base-revision "origin/main@{1 day ago}" --forfeiture this-run',
    );
  });

  it("quotes a base revision that holds a single quote and a dollar sign", () => {
    const command = createPruneCommand({
      invocation: "installed-hone",
      repo: ".",
      base: { kind: "commit", revision: "topic's-$HOME" },
      forfeiture: undefined,
    });

    expect(command).toBe(
      `npm exec --no -- hone prune-debt --repo . --base-revision 'topic'"'"'s-$HOME'`,
    );
  });

  it("passes on the check's target and forfeiture", () => {
    const command = createPruneCommand({
      invocation: "installed-hone",
      repo: ".",
      base: { kind: "target", target: "trial-landing" },
      forfeiture: "this-run",
    });

    expect(command).toBe(
      "npm exec --no -- hone prune-debt --repo . --target trial-landing --forfeiture this-run",
    );
  });

  it("names the remote's default branch as its target", () => {
    const command = createPruneCommand({
      invocation: "installed-hone",
      repo: ".",
      base: { kind: "default-branch", remote: "upstream" },
      forfeiture: undefined,
    });

    expect(command).toBe(
      "npm exec --no -- hone prune-debt --repo . --target refs/remotes/upstream/HEAD",
    );
  });

  it("lets the checkout prune script supply its own repository argument", () => {
    const command = createPruneCommand({
      invocation: "hone-checkout",
      repo: ".",
      base: { kind: "target", target: "trial-landing" },
      forfeiture: "this-run",
    });

    expect(command).toBe(
      "corepack pnpm run prune-debt --target trial-landing --forfeiture this-run",
    );
  });
});

describe("createRemedyLocation", () => {
  it("keeps a folder whose name starts with a dash from reading as an option", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

    const location = createRemedyLocation({ path, repo: "-shop", invocation: "installed-hone" });

    expect(location).toEqual({ invocation: "installed-hone", repo: "./-shop" });
  });
});
