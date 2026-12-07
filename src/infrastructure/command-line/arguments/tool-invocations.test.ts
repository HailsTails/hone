import { describe, expect, it } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createPathPort } from "../../node/path-port.ts";
import { projectCommandOf, createPruneCommand } from "./tool-invocations.ts";

const POSIX_PATH = createPathPort({
  flavour: "posix",
  workingDirectory: () => "/work/shop/packages/web",
});

const INSTALLED_ENTRY = "file:///work/shop/node_modules/@hailstails/hone/src/hone.js";

describe("projectCommandOf", () => {
  it("runs the installed entry file with node by its absolute path, with the repository root the check measured", () => {
    const command = projectCommandOf({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect(command).toEqual({
      outcome: "ok",
      value: "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop",
    });
  });

  it("quotes a path holding a space", () => {
    const command = projectCommandOf({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: absoluteRootOf("/work/my shop"),
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        'node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo "/work/my shop"',
    });
  });

  it("writes Windows paths with forward slashes", () => {
    const command = projectCommandOf({
      path: createPathPort({ flavour: "windows", workingDirectory: () => "D:\\elsewhere" }),
      moduleUrl: "file:///C:/work/shop/node_modules/@hailstails/hone/src/hone.js",
      repoRoot: absoluteRootOf("C:\\work\\shop"),
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        "node C:/work/shop/node_modules/@hailstails/hone/src/hone.js project --repo C:/work/shop",
    });
  });

  it("fails as install-root-unresolvable when the module URL is not a file URL", () => {
    const command = projectCommandOf({
      path: POSIX_PATH,
      moduleUrl: "https://example.com/tool-command.js",
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect(command).toMatchObject({
      outcome: "failed",
      error: { kind: "install-root-unresolvable", url: "https://example.com/tool-command.js" },
    });
  });
});

describe("createPruneCommand", () => {
  it("passes no-new-findings on to the suggested prune command", () => {
    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: absoluteRootOf("/work/shop"),
      base: { kind: "commit", revision: "pinned" },
      forfeiture: "no-new-findings",
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        "node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop --base-revision pinned --forfeiture no-new-findings",
    });
  });

  it("passes on the --base-revision and --forfeiture the check was given, quoting a revision that holds a space", () => {
    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: absoluteRootOf("/work/shop"),
      base: { kind: "commit", revision: "origin/main@{1 day ago}" },
      forfeiture: "this-run",
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        'node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop --base-revision "origin/main@{1 day ago}" --forfeiture this-run',
    });
  });

  it("passes on the target the run measured from", () => {
    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: absoluteRootOf("/work/shop"),
      base: { kind: "target", target: "origin/main" },
      forfeiture: undefined,
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        "node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop --target origin/main",
    });
  });

  it("passes on a remote's default branch the run measured from as its target", () => {
    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: absoluteRootOf("/work/shop"),
      base: { kind: "default-branch", remote: "upstream" },
      forfeiture: undefined,
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        "node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop --target refs/remotes/upstream/HEAD",
    });
  });

  it("fails as install-root-unresolvable when the module URL is not a file URL", () => {
    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: "https://example.com/tool-command.js",
      repoRoot: absoluteRootOf("/work/shop"),
      base: { kind: "none" },
      forfeiture: undefined,
    });

    expect(command).toMatchObject({
      outcome: "failed",
      error: { kind: "install-root-unresolvable", url: "https://example.com/tool-command.js" },
    });
  });
});
