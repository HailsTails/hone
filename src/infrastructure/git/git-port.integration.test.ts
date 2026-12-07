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
  createDefaultGitCommitPort,
  createDefaultGitExecutionPort,
  createDefaultGitPort,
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

const directories = createDefaultDirectoryTreePort({});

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

    expect(renamed).toEqual({
      outcome: "ok",
      value: new Map([["moved.ts", { basePath: "old.ts", content: "unchanged" }]]),
    });
  });
});
