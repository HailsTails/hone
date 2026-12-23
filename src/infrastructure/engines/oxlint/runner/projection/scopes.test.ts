import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createProjectionScopes, createScopeFilePath, findUntrackedConfig } from "./scopes.ts";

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

    expect(scopes).toEqual({
      outcome: "ok",
      value: [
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
      ],
    });
  });

  it("fails as the tool, naming the folder, when two Oxlint configs govern one folder", () => {
    const first = createRepoPath("packages/app/.oxlintrc.json");
    assert(first.outcome === "ok");
    const second = createRepoPath("packages/app/oxlint.config.ts");
    assert(second.outcome === "ok");

    const scopes = createProjectionScopes({ trackedPaths: [first.value, second.value], files: [] });

    expect(scopes).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: "More than one Oxlint config governs packages/app" },
      },
    });
  });
});

describe("createScopeFilePath", () => {
  it("names a file at the repository root when the scope has no directory", () => {
    const file = createScopeFilePath(undefined, "hone.oxlint.json");

    expect(file).toEqual({ outcome: "ok", value: "hone.oxlint.json" });
  });

  it("names a file inside the scope's directory", () => {
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const file = createScopeFilePath(directory.value, "hone.oxlint.json");

    expect(file).toEqual({ outcome: "ok", value: "packages/app/hone.oxlint.json" });
  });

  it("fails as the tool when the name would leave the repository", () => {
    const file = createScopeFilePath(undefined, "../hone.oxlint.json");

    expect(file).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "unconverted", text: "Invalid Oxlint scope file path ../hone.oxlint.json" },
      },
    });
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
