import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createProjectionScopes, findUntrackedConfig } from "./scopes.ts";

describe("createProjectionScopes", () => {
  it("assigns each file to its nearest tracked Oxlint config", () => {
    const root = createRepoPath(".oxlintrc.json");
    assert(root.outcome === "ok");
    const parent = createRepoPath("packages/.oxlintrc.jsonc");
    assert(parent.outcome === "ok");
    const nested = createRepoPath("packages/app/oxlint.config.ts");
    assert(nested.outcome === "ok");
    const main = createRepoPath("main.ts");
    assert(main.outcome === "ok");
    const shared = createRepoPath("packages/shared/index.ts");
    assert(shared.outcome === "ok");
    const app = createRepoPath("packages/app/index.ts");
    assert(app.outcome === "ok");

    const scopes = createProjectionScopes({
      trackedPaths: [nested.value, root.value, parent.value, main.value, shared.value, app.value],
      files: [main.value, shared.value, app.value],
    });

    expect(scopes).toEqual([
      { directory: undefined, config: root.value, file: "hone.oxlint.json", files: [main.value] },
      {
        directory: "packages",
        config: parent.value,
        file: "packages/hone.oxlint.json",
        files: [shared.value],
      },
      {
        directory: "packages/app",
        config: nested.value,
        file: "packages/app/hone.oxlint.json",
        files: [app.value],
      },
    ]);
  });
});

describe("findUntrackedConfig", () => {
  it("detects a local package config that would shadow the tracked root", () => {
    const root = createRepoPath(".oxlintrc.json");
    assert(root.outcome === "ok");
    const nested = "app/.oxlintrc.json";
    const app = createRepoPath("app/index.ts");
    assert(app.outcome === "ok");
    const exists = vi
      .fn<(file: string) => "present" | "absent">()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("absent")
      .mockReturnValue("present");

    const found = findUntrackedConfig({ trackedPaths: [root.value], files: [app.value], exists });

    expect(found).toBe(nested);
    expect(exists).not.toHaveBeenCalledWith(root.value);
  });
});
