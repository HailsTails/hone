import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { projectCommandOf, createPruneCommand } from "./tool-invocations.ts";

const POSIX_PATH = createPathPort({
  flavour: "posix",
  workingDirectory: () => "/work/shop/packages/web",
});

const INSTALLED_ENTRY = "file:///work/shop/node_modules/@hailstails/hone/src/hone.js";

describe("projectCommandOf", () => {
  it("runs the installed entry file with node by its absolute path, with the repository root the check measured", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const command = projectCommandOf({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: shop.value,
    });

    expect(command).toEqual({
      outcome: "ok",
      value: "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop",
    });
  });

  it("quotes a path holding a space", () => {
    const myShop = createAbsoluteRoot("/work/my shop");
    assert(myShop.outcome === "ok");

    const command = projectCommandOf({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: myShop.value,
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        'node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo "/work/my shop"',
    });
  });

  it("writes Windows paths with forward slashes", () => {
    const shop = createAbsoluteRoot("C:\\work\\shop");
    assert(shop.outcome === "ok");

    const command = projectCommandOf({
      path: createPathPort({ flavour: "windows", workingDirectory: () => "D:\\elsewhere" }),
      moduleUrl: "file:///C:/work/shop/node_modules/@hailstails/hone/src/hone.js",
      repoRoot: shop.value,
    });

    expect(command).toEqual({
      outcome: "ok",
      value:
        "node C:/work/shop/node_modules/@hailstails/hone/src/hone.js project --repo C:/work/shop",
    });
  });

  it("fails as install-root-unresolvable when the module URL is not a file URL", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const command = projectCommandOf({
      path: POSIX_PATH,
      moduleUrl: "https://example.com/tool-command.js",
      repoRoot: shop.value,
    });

    expect(command).toMatchObject({
      outcome: "failed",
      error: { kind: "install-root-unresolvable", url: "https://example.com/tool-command.js" },
    });
  });
});

describe("createPruneCommand", () => {
  it("passes no-new-findings on to the suggested prune command", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: shop.value,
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
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: shop.value,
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
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: shop.value,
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
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: INSTALLED_ENTRY,
      repoRoot: shop.value,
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
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const command = createPruneCommand({
      path: POSIX_PATH,
      moduleUrl: "https://example.com/tool-command.js",
      repoRoot: shop.value,
      base: { kind: "none" },
      forfeiture: undefined,
    });

    expect(command).toMatchObject({
      outcome: "failed",
      error: { kind: "install-root-unresolvable", url: "https://example.com/tool-command.js" },
    });
  });
});
