import { assert, describe, expect, it, onTestFinished } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { absolutePathSchema } from "../content-files/absolute-path.ts";
import { createDefaultDirectoryTreePort } from "../node/file-system/directory-tree-port.ts";
import {
  createDefaultDirectoryPort,
  createDefaultFileTextPort,
} from "../node/file-system/file-system-port.ts";
import { createTemporaryDirectoryOutside } from "../node/file-system/temporary-directory-port.ts";
import {
  createDefaultGitChangeHistoryPort,
  createDefaultGitCommitPort,
  createDefaultGitExecutionPort,
  createDefaultGitPort,
  createDefaultGitPrePushPort,
} from "./git-port.ts";

const IDENTITY = [
  "-c",
  "user.name=hone",
  "-c",
  "user.email=hone@invalid",
  "-c",
  "commit.gpgsign=false",
];

const fileText = createDefaultFileTextPort({});

const git = createDefaultGitExecutionPort({});

const directory = createDefaultDirectoryPort({});

const directories = createDefaultDirectoryTreePort();

const port = createDefaultGitPort();

describe("createDefaultGitPort over a package folder below the git root", () => {
  it("lists only the package's own changed paths, relative to the package", () => {
    const created = createTemporaryDirectoryOutside({
      outside: absolutePathSchema.parse(import.meta.dirname),
    });
    assert(created.outcome === "ok");
    onTestFinished(() => {
      directories.remove({ path: created.value });
    });
    const root = created.value;
    directory.create({ path: absolutePathSchema.parse(`${root}/pkg`) });
    directory.create({ path: absolutePathSchema.parse(`${root}/other`) });
    git.run({ arguments: ["-C", root, "init", "-q"] });
    fileText.write({ path: `${root}/pkg/kept.ts`, text: "export const kept = 1;\n" });
    fileText.write({ path: `${root}/other/other.ts`, text: "export const other = 1;\n" });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "base"] });
    const base = createDefaultGitCommitPort().readCommit({ repoRoot: root, revision: "HEAD" });
    assert(base.outcome === "ok");
    fileText.write({ path: `${root}/pkg/kept.ts`, text: "export const kept = 2;\n" });
    fileText.write({ path: `${root}/other/other.ts`, text: "export const other = 2;\n" });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "edits"] });
    fileText.write({ path: `${root}/pkg/added.ts`, text: "export const added = 1;\n" });
    git.run({ arguments: ["-C", root, "add", "-N", "pkg/added.ts"] });

    const changed = port.changedSince({
      repoRoot: absolutePathSchema.parse(`${root}/pkg`),
      since: base.value,
    });

    expect(changed).toEqual({ outcome: "ok", value: ["kept.ts", "added.ts"] });
  });

  it("refuses tracked edits only in the tree the pre-push check will measure", () => {
    const created = createTemporaryDirectoryOutside({
      outside: absolutePathSchema.parse(import.meta.dirname),
    });
    assert(created.outcome === "ok");
    onTestFinished(() => {
      directories.remove({ path: created.value });
    });
    const root = created.value;
    const packageRoot = absolutePathSchema.parse(`${root}/pkg`);
    const siblingRoot = absolutePathSchema.parse(`${root}/pkg-other`);
    directory.create({ path: packageRoot });
    directory.create({ path: siblingRoot });
    git.run({ arguments: ["-C", root, "init", "-q"] });
    fileText.write({ path: `${packageRoot}/kept.ts`, text: "export const kept = 1;\n" });
    fileText.write({ path: `${siblingRoot}/edited.ts`, text: "export const edited = 1;\n" });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "base"] });
    const head = createDefaultGitCommitPort().readCommit({ repoRoot: root, revision: "HEAD" });
    assert(head.outcome === "ok");
    fileText.write({ path: `${siblingRoot}/edited.ts`, text: "export const edited = 2;\n" });
    const push = createDefaultGitPrePushPort();
    const update = {
      remote: "origin",
      updates: `refs/heads/topic ${head.value} refs/heads/topic 0000000000000000000000000000000000000000\n`,
    };

    const packageCheck = push.resolveScope({ repoRoot: packageRoot, ...update });
    const siblingCheck = push.resolveScope({ repoRoot: siblingRoot, ...update });
    const rootCheck = push.resolveScope({ repoRoot: root, ...update });

    const dirty = {
      outcome: "failed",
      error: { kind: "tracked-files-changed" },
    };
    expect({ packageCheck, siblingCheck, rootCheck }).toEqual({
      packageCheck: { outcome: "ok", value: { kind: "check" } },
      siblingCheck: dirty,
      rootCheck: dirty,
    });
  });

  it("reads a package file's base text from the package's own path", () => {
    const created = createTemporaryDirectoryOutside({
      outside: absolutePathSchema.parse(import.meta.dirname),
    });
    assert(created.outcome === "ok");
    onTestFinished(() => {
      directories.remove({ path: created.value });
    });
    const root = created.value;
    directory.create({ path: absolutePathSchema.parse(`${root}/pkg`) });
    git.run({ arguments: ["-C", root, "init", "-q"] });
    fileText.write({ path: `${root}/pkg/kept.ts`, text: "export const kept = 1;\n" });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "base"] });
    const base = createDefaultGitCommitPort().readCommit({ repoRoot: root, revision: "HEAD" });
    assert(base.outcome === "ok");
    const kept = createRepoPath("kept.ts");
    assert(kept.outcome === "ok");

    const baseText = port.textInBase({
      repoRoot: absolutePathSchema.parse(`${root}/pkg`),
      commit: base.value,
      file: kept.value,
    });

    expect(baseText).toEqual({
      outcome: "ok",
      value: { presence: "present-in-base", text: "export const kept = 1;\n" },
    });
  });

  it("maps a renamed package path to the path it had in the base", () => {
    const created = createTemporaryDirectoryOutside({
      outside: absolutePathSchema.parse(import.meta.dirname),
    });
    assert(created.outcome === "ok");
    onTestFinished(() => {
      directories.remove({ path: created.value });
    });
    const root = created.value;
    directory.create({ path: absolutePathSchema.parse(`${root}/pkg`) });
    git.run({ arguments: ["-C", root, "init", "-q"] });
    fileText.write({
      path: `${root}/pkg/old.ts`,
      text: "export const old = 1;\nexport const stays = 2;\nexport const same = 3;\n",
    });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "base"] });
    const base = createDefaultGitCommitPort().readCommit({ repoRoot: root, revision: "HEAD" });
    assert(base.outcome === "ok");
    git.run({ arguments: ["-C", root, "mv", "pkg/old.ts", "pkg/moved.ts"] });

    const renamed = port.renamedSince({
      repoRoot: absolutePathSchema.parse(`${root}/pkg`),
      since: base.value,
    });

    fileText.write({
      path: `${root}/pkg/moved.ts`,
      text: "export const old = 1;\nexport const added = 4;\nexport const stays = 2;\nexport const same = 3;\nexport const last = 5;\n",
    });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "move and edit"] });
    const repoRoot = absolutePathSchema.parse(`${root}/pkg`);
    git.run({ arguments: ["-C", root, "config", "diff.interHunkContext", "10"] });
    const history = createDefaultGitChangeHistoryPort();

    const commits = history.readCommits({ repoRoot });

    assert(commits.outcome === "ok");
    const [move] = commits.value;
    assert(move !== undefined);
    const [change] = move.changes;
    assert(change !== undefined);

    const added = history.readAddedLines({ repoRoot, commit: move.commit, change });

    expect(renamed).toEqual({
      outcome: "ok",
      value: new Map([["moved.ts", { basePath: "old.ts", content: "unchanged" }]]),
    });

    expect(move.changes).toEqual([{ kind: "renamed", from: "old.ts", to: "moved.ts" }]);
    expect(added).toEqual({
      outcome: "ok",
      value: [
        { line: 2, text: "export const added = 4;" },
        { line: 5, text: "export const last = 5;" },
      ],
    });
  });
});

describe("createDefaultGitPort at the git root", () => {
  it("lists the tracked paths unquoted, leaving out untracked and ignored files", () => {
    const created = createTemporaryDirectoryOutside({
      outside: absolutePathSchema.parse(import.meta.dirname),
    });
    assert(created.outcome === "ok");
    onTestFinished(() => {
      directories.remove({ path: created.value });
    });
    const root = created.value;
    directory.create({ path: absolutePathSchema.parse(`${root}/src`) });
    git.run({ arguments: ["-C", root, "init", "-q"] });
    fileText.write({ path: `${root}/.gitignore`, text: "ignored.ts\n" });
    fileText.write({ path: `${root}/src/naïve name.ts`, text: "export const naive = 1;\n" });
    fileText.write({ path: `${root}/src/plain.ts`, text: "export const plain = 1;\n" });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "base"] });
    fileText.write({ path: `${root}/src/untracked.ts`, text: "export const untracked = 1;\n" });
    fileText.write({ path: `${root}/ignored.ts`, text: "export const ignored = 1;\n" });

    const tracked = port.trackedEntries({ repoRoot: root });

    expect(tracked).toEqual({
      outcome: "ok",
      value: [
        { kind: "file", path: ".gitignore" },
        { kind: "file", path: "src/naïve name.ts" },
        { kind: "file", path: "src/plain.ts" },
      ],
    });
  });

  it("unites the committed, uncommitted and untracked paths since the base, leaving out ignored files", () => {
    const created = createTemporaryDirectoryOutside({
      outside: absolutePathSchema.parse(import.meta.dirname),
    });
    assert(created.outcome === "ok");
    onTestFinished(() => {
      directories.remove({ path: created.value });
    });
    const root = created.value;
    git.run({ arguments: ["-C", root, "init", "-q"] });
    fileText.write({ path: `${root}/.gitignore`, text: "ignored.ts\n" });
    fileText.write({ path: `${root}/committed.ts`, text: "export const committed = 1;\n" });
    fileText.write({ path: `${root}/staged.ts`, text: "export const staged = 1;\n" });
    fileText.write({ path: `${root}/unstaged.ts`, text: "export const unstaged = 1;\n" });
    fileText.write({ path: `${root}/kept.ts`, text: "export const kept = 1;\n" });
    git.run({ arguments: ["-C", root, "add", "-A"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "base"] });
    const base = createDefaultGitCommitPort().readCommit({ repoRoot: root, revision: "HEAD" });
    assert(base.outcome === "ok");
    fileText.write({ path: `${root}/committed.ts`, text: "export const committed = 2;\n" });
    git.run({ arguments: ["-C", root, "add", "committed.ts"] });
    git.run({ arguments: ["-C", root, ...IDENTITY, "commit", "-q", "-m", "edit"] });
    fileText.write({ path: `${root}/staged.ts`, text: "export const staged = 2;\n" });
    git.run({ arguments: ["-C", root, "add", "staged.ts"] });
    fileText.write({ path: `${root}/unstaged.ts`, text: "export const unstaged = 2;\n" });
    fileText.write({ path: `${root}/untracked.ts`, text: "export const untracked = 1;\n" });
    fileText.write({ path: `${root}/ignored.ts`, text: "export const ignored = 1;\n" });

    const changed = port.changedSince({ repoRoot: root, since: base.value });

    expect(changed).toEqual({
      outcome: "ok",
      value: ["committed.ts", "staged.ts", "unstaged.ts", "untracked.ts"],
    });
  });
});
