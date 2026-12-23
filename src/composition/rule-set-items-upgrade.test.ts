import { assert, describe, expect, it, vi } from "vitest";

import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import type { DeclaredRuleSet } from "../domain/settings/settings-file.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { runRuleSetItemsUpgrade } from "./rule-set-items-upgrade.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const FACTS_PAGE = "# Title\n\n```json\n{}\n```\n\nProse.\n";

describe("runRuleSetItemsUpgrade", () => {
  it("returns the moved files of every declared rule set", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    const installRoot = createAbsoluteRoot("/install");
    assert(repoRoot.outcome === "ok");
    assert(installRoot.outcome === "ok");
    const uiFolder = createRepoPath("packages/ui");
    assert(uiFolder.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ui = createRuleSetName("ui");
    assert(ui.outcome === "ok");
    const located: RepositoryLocated = {
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    };
    const ruleSets: readonly DeclaredRuleSet[] = [
      { name: acme.value, location: { location: "repo-root" } },
      {
        name: ui.value,
        location: { location: "folder", path: uiFolder.value },
      },
    ];
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "first.md", kind: "file" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "second.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: FACTS_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: FACTS_PAGE }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const expectedFiles = [
      { path: "/repo/rules/cases/first.json", folder: "/repo/rules/cases", text: "{}\n" },
      {
        path: "/repo/rules/cases/first.md",
        folder: "/repo/rules/cases",
        text: "# Title\n\nProse.\n",
      },
      {
        path: "/repo/packages/ui/rules/cases/second.json",
        folder: "/repo/packages/ui/rules/cases",
        text: "{}\n",
      },
      {
        path: "/repo/packages/ui/rules/cases/second.md",
        folder: "/repo/packages/ui/rules/cases",
        text: "# Title\n\nProse.\n",
      },
    ];

    const upgraded = runRuleSetItemsUpgrade({
      ports: { fileText, directory, path: PATH },
      located,
      ruleSets,
    });

    expect(upgraded).toStrictEqual({ outcome: "ok", value: expectedFiles });
  });

  it("writes each moved file, making its folder", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    const installRoot = createAbsoluteRoot("/install");
    assert(repoRoot.outcome === "ok");
    assert(installRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "first.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: FACTS_PAGE }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const makes = vi.mocked(directory.create).mock.calls;
    const writes = vi.mocked(fileText.write).mock.calls;

    runRuleSetItemsUpgrade({
      ports: { fileText, directory, path: PATH },
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      ruleSets: [{ name: acme.value, location: { location: "repo-root" } }],
    });

    expect(makes).toStrictEqual([[{ path: "/repo/rules/cases" }], [{ path: "/repo/rules/cases" }]]);
    expect(writes).toStrictEqual([
      [{ path: "/repo/rules/cases/first.json", text: "{}\n" }],
      [{ path: "/repo/rules/cases/first.md", text: "# Title\n\nProse.\n" }],
    ]);
  });

  it("writes nothing when no rule set is declared", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    const installRoot = createAbsoluteRoot("/install");
    assert(repoRoot.outcome === "ok");
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>(),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const upgraded = runRuleSetItemsUpgrade({
      ports: { fileText, directory, path: PATH },
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      ruleSets: [],
    });

    expect(upgraded).toStrictEqual({ outcome: "ok", value: [] });
    expect(fileText.write).not.toHaveBeenCalled();
  });

  it("fails as unwritable naming the path of a write that fails, writing nothing after it", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    const installRoot = createAbsoluteRoot("/install");
    assert(repoRoot.outcome === "ok");
    assert(installRoot.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "first.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: FACTS_PAGE }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unwritable",
          path: "/repo/rules/cases/first.md",
          detail: { kind: "parser-text", parser: "node", text: "read-only" },
        },
      }),
    };

    const upgraded = runRuleSetItemsUpgrade({
      ports: { fileText, directory, path: PATH },
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      ruleSets: [{ name: acme.value, location: { location: "repo-root" } }],
    });

    expect(upgraded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/repo/rules/cases/first.md",
        detail: { kind: "parser-text", parser: "node", text: "read-only" },
      },
    });
    expect(fileText.write).toHaveBeenCalledTimes(1);
  });

  it("fails as unwritable naming a folder it cannot make, writing nothing", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    const installRoot = createAbsoluteRoot("/install");
    const casesFolder = createAbsoluteRoot("/repo/rules/cases");
    assert(repoRoot.outcome === "ok");
    assert(installRoot.outcome === "ok");
    assert(casesFolder.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "cases", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "first.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "directory-uncreatable",
          path: casesFolder.value,
          detail: { kind: "parser-text", parser: "node", text: "read-only" },
        },
      }),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: FACTS_PAGE }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const upgraded = runRuleSetItemsUpgrade({
      ports: { fileText, directory, path: PATH },
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      ruleSets: [{ name: acme.value, location: { location: "repo-root" } }],
    });

    expect(upgraded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/repo/rules/cases",
        detail: { kind: "parser-text", parser: "node", text: "read-only" },
      },
    });
    expect(fileText.write).not.toHaveBeenCalled();
  });
});
