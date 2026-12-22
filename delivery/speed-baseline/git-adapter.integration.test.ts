import { assert, describe, expect, it, onTestFinished, vi } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultGitExecutionPort } from "../../src/infrastructure/git/git-port.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createTemporaryDirectoryOutside } from "../../src/infrastructure/node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";
import { ADOPTION_FILE_PATHSPECS } from "./adoption-files.ts";
import { createDirectoryRemovalPort } from "./directory-removal-adapter.ts";
import {
  createBaselineCheckoutPort,
  createTargetCopyPort,
  createTargetTreePort,
} from "./git-adapter.ts";
import type { HoneDependenciesPort } from "./hone-dependencies-port.ts";
import type { HonePackagePort } from "./hone-package-port.ts";
import { readTargetTree } from "./read-target-tree.ts";
import { removeTargetCopy } from "./remove-sample.ts";
import { removeSpeedSides } from "./speed-baseline-cleanup.ts";
import { mapSpeedBaselineOutcomeToReport } from "./speed-baseline-report.ts";
import { createTemporaryFolderPort } from "./temporary-folder-adapter.ts";
import { writeTarballs } from "./write-tarballs.ts";

const EMPTY_COMMIT = [
  "-c",
  "commit.gpgSign=false",
  "-c",
  "core.hooksPath=.git/no-hooks",
  "-c",
  "user.name=proof",
  "-c",
  "user.email=proof@example.test",
  "commit",
  "--quiet",
  "--allow-empty",
  "-m",
  "base",
];

const scratch = createDefaultScratchFilesPort();

const git = createDefaultGitExecutionPort({});

const path = createDefaultPathPort({});

const fileText = createDefaultFileTextPort({});

const directories = createDirectoryRemovalPort({ tree: createDefaultDirectoryTreePort() });

const copies = createTargetCopyPort({ git, path });

describe("readTargetTree, through real git", () => {
  it("snapshots a working-tree change while preserving the repository's index with split-index enabled", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    const source = path.join({ segments: [repo, "working.txt"] });
    git.run({ arguments: ["init", "--quiet", "--template="], cwd: repo });
    fileText.write({ path: source, text: "base" });
    git.run({
      arguments: ["-c", "core.splitIndex=false", "add", "--force", "working.txt"],
      cwd: repo,
    });
    git.run({ arguments: ["-c", "core.splitIndex=false", ...EMPTY_COMMIT], cwd: repo });
    const configured = git.run({
      arguments: ["config", "--local", "core.splitIndex", "true"],
      cwd: repo,
    });
    fileText.write({ path: source, text: "changed" });
    const hostDirectories = createDefaultDirectoryPort({});
    const hashIndex = () =>
      git.run({ arguments: ["hash-object", "--no-filters", ".git/index"], cwd: repo });
    const previous = hashIndex();
    assert(previous.outcome === "ok");
    const gitDirectory = absolutePathSchema.parse(path.join({ segments: [repo, ".git"] }));
    const entriesBefore = hostDirectories.list({ path: gitDirectory });
    assert(entriesBefore.outcome === "ok");
    const ports = {
      temporaryFolders: createTemporaryFolderPort({
        path,
        directories: hostDirectories,
        allocateOutside: createTemporaryDirectoryOutside,
      }),
      directories,
      trees: createTargetTreePort({ git, path, createGit: createDefaultGitExecutionPort }),
    };

    const snapshot = readTargetTree({ ports, repo, excluded: [] });

    assert(snapshot.tree.outcome === "ok");
    const contents = git.run({
      arguments: ["show", `${snapshot.tree.value}:working.txt`],
      cwd: repo,
    });
    const entries = hostDirectories.list({ path: gitDirectory });
    const indexHash = hashIndex();

    expect(configured).toEqual({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    expect(contents).toEqual({
      outcome: "ok",
      value: { status: 0, stdout: "changed", stderr: "" },
    });
    expect(indexHash).toEqual({
      outcome: "ok",
      value: { status: 0, stdout: previous.value.stdout, stderr: "" },
    });
    expect(snapshot.leftovers).toEqual([]);
    expect(entries).toEqual(entriesBefore);
  });
});

describe("readTargetTree leaving out the adoption files, through real git", () => {
  it("keeps the source files and drops records, settings and projections at any depth", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    const hostDirectories = createDefaultDirectoryPort({});
    git.run({ arguments: ["init", "--quiet", "--template="], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    hostDirectories.create({
      path: absolutePathSchema.parse(path.join({ segments: [repo, "hone-records", "debt"] })),
    });
    hostDirectories.create({
      path: absolutePathSchema.parse(path.join({ segments: [repo, "packages", "app"] })),
    });
    fileText.write({ path: path.join({ segments: [repo, "unit.ts"] }), text: "unit" });
    fileText.write({ path: path.join({ segments: [repo, "hone.config.json"] }), text: "{}" });
    fileText.write({ path: path.join({ segments: [repo, "hone.eslint.mjs"] }), text: "" });
    fileText.write({ path: path.join({ segments: [repo, "hone.eslint.d.mts"] }), text: "" });
    fileText.write({
      path: path.join({ segments: [repo, "hone-records", "debt", "claimed-type.json"] }),
      text: "{}",
    });
    fileText.write({
      path: path.join({ segments: [repo, "packages", "app", "hone.oxlint.json"] }),
      text: "{}",
    });
    fileText.write({
      path: path.join({ segments: [repo, "packages", "app", "hone.config.json"] }),
      text: "{}",
    });
    fileText.write({
      path: path.join({ segments: [repo, "packages", "app", "page.ts"] }),
      text: "page",
    });
    const ports = {
      temporaryFolders: createTemporaryFolderPort({
        path,
        directories: hostDirectories,
        allocateOutside: createTemporaryDirectoryOutside,
      }),
      directories,
      trees: createTargetTreePort({ git, path, createGit: createDefaultGitExecutionPort }),
    };

    const snapshot = readTargetTree({ ports, repo, excluded: ADOPTION_FILE_PATHSPECS });

    assert(snapshot.tree.outcome === "ok");
    const listed = git.run({
      arguments: ["ls-tree", "-r", "--name-only", snapshot.tree.value],
      cwd: repo,
    });

    expect(listed).toEqual({
      outcome: "ok",
      value: { status: 0, stdout: "packages/app/page.ts\nunit.ts\n", stderr: "" },
    });
  });
});

describe("a failed baseline checkout, through real git", () => {
  it("reports the original hook failure and the worktree that became registered", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet", "--template="], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    fileText.write({
      path: `${repo}/post-checkout`,
      text: "#!/bin/sh\nprintf 'proof checkout hook failed\\n' >&2\nexit 1\n",
    });
    git.run({
      arguments: ["update-index", "--add", "--chmod=+x", "--", "post-checkout"],
      cwd: repo,
    });
    git.run({ arguments: ["checkout-index", "--force", "--", "post-checkout"], cwd: repo });
    git.run({ arguments: ["config", "--local", "core.hooksPath", repo], cwd: repo });
    const checkouts = createBaselineCheckoutPort({ git, path, repository: repo });
    const place = checkouts.read({ revision: "HEAD" });
    assert(place.outcome === "ok");

    const written = checkouts.write({ revision: "HEAD", directory: place.value });

    assert(written.outcome === "failed");
    const report = mapSpeedBaselineOutcomeToReport({
      outcome: {
        kind: "unprepared",
        refusal: { side: "baseline", failure: written.error },
        leftovers: [],
      },
    });
    const commonFromCheckout = git.run({
      arguments: ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      cwd: place.value,
    });
    const commonFromRepository = git.run({
      arguments: ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      cwd: repo,
    });
    const prefixInCheckout = git.run({
      arguments: ["rev-parse", "--show-prefix"],
      cwd: place.value,
    });

    assert(commonFromRepository.outcome === "ok");
    expect({ common: commonFromCheckout, prefix: prefixInCheckout }).toEqual({
      common: {
        outcome: "ok",
        value: { status: 0, stdout: commonFromRepository.value.stdout, stderr: "" },
      },
      prefix: { outcome: "ok", value: { status: 0, stdout: "\n", stderr: "" } },
    });
    expect(report.exitCode).toBe(3);
    expect(report.error).toContain("proof checkout hook failed");
    expect(report.error).toContain(place.value);
  });

  it("survives a refused checkout and the clean-up after it", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const checkouts = createBaselineCheckoutPort({ git, path, repository: repo });
    const place = checkouts.read({ revision: "HEAD" });
    assert(place.outcome === "ok", "the checkout's place is named");
    checkouts.write({ revision: "HEAD", directory: place.value });
    fileText.write({ path: `${place.value}/kept.txt`, text: "kept" });
    const before = git.run({ arguments: ["worktree", "list", "--porcelain"], cwd: repo });

    const run = writeTarballs({
      ports: {
        checkouts,
        dependencies: { write: vi.fn<HoneDependenciesPort["write"]>() },
        packages: { write: vi.fn<HonePackagePort["write"]>() },
      },
      revision: "HEAD",
      headRoot: repo,
      mode: "compare",
    });
    const ports = { copies, checkouts, directories };
    const leftovers = removeSpeedSides({ ports, repo, installs: [], checkouts: run.checkouts });

    const after = git.run({ arguments: ["worktree", "list", "--porcelain"], cwd: repo });
    const kept = fileText.read({ path: `${place.value}/kept.txt` });

    const output = expect.stringContaining("already exists");
    const command = { kind: "exited", status: 128, output };

    expect({ run, leftovers, after, kept }).toEqual({
      run: {
        checkouts: [],
        tarballs: {
          outcome: "failed",
          error: { side: "baseline", failure: { kind: "baseline-unchecked-out", command } },
        },
      },
      leftovers: [],
      after: before,
      kept: { outcome: "ok", value: "kept" },
    });
  });

  it("survives, locked, a refused checkout and the clean-up after it", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const checkouts = createBaselineCheckoutPort({ git, path, repository: repo });
    const place = checkouts.read({ revision: "HEAD" });
    assert(place.outcome === "ok", "the checkout's place is named");
    checkouts.write({ revision: "HEAD", directory: place.value });
    fileText.write({ path: `${place.value}/kept.txt`, text: "kept" });
    git.run({ arguments: ["worktree", "lock", place.value], cwd: repo });
    const before = git.run({ arguments: ["worktree", "list", "--porcelain"], cwd: repo });

    const run = writeTarballs({
      ports: {
        checkouts,
        dependencies: { write: vi.fn<HoneDependenciesPort["write"]>() },
        packages: { write: vi.fn<HonePackagePort["write"]>() },
      },
      revision: "HEAD",
      headRoot: repo,
      mode: "compare",
    });
    const ports = { copies, checkouts, directories };
    const leftovers = removeSpeedSides({ ports, repo, installs: [], checkouts: run.checkouts });

    const after = git.run({ arguments: ["worktree", "list", "--porcelain"], cwd: repo });
    const kept = fileText.read({ path: `${place.value}/kept.txt` });

    const output = expect.stringContaining("already exists");
    const command = { kind: "exited", status: 128, output };

    expect({ run, leftovers, after, kept }).toEqual({
      run: {
        checkouts: [],
        tarballs: {
          outcome: "failed",
          error: { side: "baseline", failure: { kind: "baseline-unchecked-out", command } },
        },
      },
      leftovers: [],
      after: before,
      kept: { outcome: "ok", value: "kept" },
    });
  });
});

describe("createTargetCopyPort write, through real git", () => {
  it("accepts an empty folder at the side's fixed place", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const place = copies.read({ repo, place: { kind: "install", side: "baseline" } });
    assert(place.outcome === "ok", "the side's place is named");
    scratch.makeDirectory({ path: place.value });

    const written = copies.write({ repo, directory: place.value });

    expect(written).toEqual({ outcome: "ok", value: null });
  });

  it("refuses a place that already holds a worktree", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const place = copies.read({ repo, place: { kind: "install", side: "baseline" } });
    assert(place.outcome === "ok", "the side's place is named");
    copies.write({ repo, directory: place.value });

    const written = copies.write({ repo, directory: place.value });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "target-uncopied",
        command: { kind: "exited", status: 128, output: expect.stringContaining("already exists") },
      },
    });
  });

  it("refuses a registered worktree whose folder is gone", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const place = copies.read({ repo, place: { kind: "install", side: "baseline" } });
    assert(place.outcome === "ok", "the side's place is named");
    copies.write({ repo, directory: place.value });
    scratch.removeTree({ path: place.value });

    const written = copies.write({ repo, directory: place.value });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "target-uncopied",
        command: {
          kind: "exited",
          status: 128,
          output: expect.stringContaining("missing but already registered"),
        },
      },
    });
  });
});

describe("removeTargetCopy, through real git", () => {
  it("removes a worktree and its untracked files", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const place = copies.read({ repo, place: { kind: "install", side: "baseline" } });
    assert(place.outcome === "ok", "the side's place is named");
    copies.write({ repo, directory: place.value });
    fileText.write({ path: `${place.value}/kept.txt`, text: "kept" });

    const leftovers = removeTargetCopy({ ports: { copies, directories }, repo, copy: place.value });
    const kept = fileText.exists({ path: `${place.value}/kept.txt` });

    expect({ leftovers, kept }).toEqual({
      leftovers: [],
      kept: "absent",
    });
  });

  it("keeps the folder of a worktree git holds locked, reporting the one leftover", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const place = copies.read({ repo, place: { kind: "install", side: "baseline" } });
    assert(place.outcome === "ok", "the side's place is named");
    copies.write({ repo, directory: place.value });
    fileText.write({ path: `${place.value}/kept.txt`, text: "kept" });
    git.run({ arguments: ["worktree", "lock", place.value], cwd: repo });

    const leftovers = removeTargetCopy({ ports: { copies, directories }, repo, copy: place.value });
    const kept = fileText.read({ path: `${place.value}/kept.txt` });

    expect({ leftovers, kept }).toEqual({
      leftovers: [
        {
          kind: "target-copy-unremoved",
          directory: place.value,
          command: { kind: "exited", status: 128, output: expect.stringContaining("locked") },
        },
      ],
      kept: { outcome: "ok", value: "kept" },
    });
  });

  it("removes the folder of a worktree git has let go", () => {
    const made = scratch.createTemporaryDirectory({ prefix: "hone-speed-" });
    assert(made.outcome === "ok", "the scratch folder is made");
    const repo = absolutePathSchema.parse(made.value);
    onTestFinished(() => {
      scratch.removeTree({ path: repo });
    });
    git.run({ arguments: ["init", "--quiet"], cwd: repo });
    git.run({ arguments: EMPTY_COMMIT, cwd: repo });
    const place = copies.read({ repo, place: { kind: "install", side: "baseline" } });
    assert(place.outcome === "ok", "the side's place is named");
    copies.write({ repo, directory: place.value });
    fileText.write({ path: `${place.value}/kept.txt`, text: "kept" });
    scratch.removeTree({ path: path.join({ segments: [repo, ".git", "worktrees"] }) });

    const leftovers = removeTargetCopy({ ports: { copies, directories }, repo, copy: place.value });
    const kept = fileText.exists({ path: `${place.value}/kept.txt` });

    expect({ leftovers, kept }).toEqual({
      leftovers: [],
      kept: "absent",
    });
  });
});
