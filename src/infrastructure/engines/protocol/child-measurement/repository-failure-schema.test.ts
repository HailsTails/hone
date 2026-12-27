import { assert, describe, expect, it } from "vitest";

import { repositoryFailureSchema } from "./repository-failure-schema.ts";

describe("repositoryFailureSchema", () => {
  it.each([
    {
      kind: "git-failed",
      command: "git ls-files",
      fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
    },
    { kind: "pushed-refs-unreadable" },
    { kind: "pushed-ref-not-checked-out", ref: "refs/heads/topic" },
    { kind: "tracked-file-skipped", file: "src/hidden.ts" },
    { kind: "tracked-file-assumed-unchanged", file: "src/hidden.ts" },
    { kind: "tracked-files-changed" },
    { kind: "tracked-name-unheld", name: "src/z\uDCFF.ts" },
  ])("reads a git failure's $kind back whole", (detail) => {
    const failure = { kind: "git-failed", detail };

    const parsed = repositoryFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an untracked config root back whole", () => {
    const failure = {
      kind: "config-root-untracked",
      root: "packages/gone",
      settingsFile: "config/hone.config.json",
    };

    const parsed = repositoryFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("reads an untracked convention folder back whole", () => {
    const failure = {
      kind: "convention-folder-untracked",
      key: "casing",
      folder: "packages/gone",
      settingsFile: "config/hone.config.json",
    };

    const parsed = repositoryFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a config root that is not a repository path", () => {
    const parsed = repositoryFailureSchema.safeParse({
      kind: "config-root-untracked",
      root: "/packages/gone",
      settingsFile: "hone.config.json",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["root"]);
  });

  it("refuses a kind no repository failure has", () => {
    const parsed = repositoryFailureSchema.safeParse({
      kind: "file-unreadable",
      path: "a",
      detail: "b",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
