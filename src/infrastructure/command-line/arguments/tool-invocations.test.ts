import { describe, expect, it } from "vitest";

import {
  PROJECT_REMEDY_COMMAND,
  UPGRADE_REMEDY_COMMAND,
  createPruneCommand,
} from "./tool-invocations.ts";

describe("repository remedies", () => {
  it("names the installed commands from the Hone root", () => {
    const remedies = [PROJECT_REMEDY_COMMAND, UPGRADE_REMEDY_COMMAND];

    expect(remedies).toEqual([
      "npm exec --no -- hone project --repo .",
      "npm exec --no -- hone upgrade --repo .",
    ]);
  });
});

describe("createPruneCommand", () => {
  it("passes no-new-findings and its pinned base on to prune", () => {
    const command = createPruneCommand({
      base: { kind: "commit", revision: "pinned" },
      forfeiture: "no-new-findings",
    });

    expect(command).toBe(
      "npm exec --no -- hone prune-debt --repo . --base-revision pinned --forfeiture no-new-findings",
    );
  });

  it("quotes a base revision that holds a space", () => {
    const command = createPruneCommand({
      base: { kind: "commit", revision: "origin/main@{1 day ago}" },
      forfeiture: "this-run",
    });

    expect(command).toBe(
      'npm exec --no -- hone prune-debt --repo . --base-revision "origin/main@{1 day ago}" --forfeiture this-run',
    );
  });

  it("passes on the check's target and forfeiture", () => {
    const command = createPruneCommand({
      base: { kind: "target", target: "trial-landing" },
      forfeiture: "this-run",
    });

    expect(command).toBe(
      "npm exec --no -- hone prune-debt --repo . --target trial-landing --forfeiture this-run",
    );
  });

  it("names the remote's default branch as its target", () => {
    const command = createPruneCommand({
      base: { kind: "default-branch", remote: "upstream" },
      forfeiture: undefined,
    });

    expect(command).toBe(
      "npm exec --no -- hone prune-debt --repo . --target refs/remotes/upstream/HEAD",
    );
  });

  it("uses the repository root when no base or forfeiture was supplied", () => {
    const command = createPruneCommand({ base: { kind: "none" }, forfeiture: undefined });

    expect(command).toBe("npm exec --no -- hone prune-debt --repo .");
  });
});
