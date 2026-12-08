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
  it("passes no-new-findings and its pinned base on to prune", () => {
    const command = createPruneCommand({
      base: { kind: "commit", revision: "pinned" },
      forfeiture: "no-new-findings",
    });

    expect(command).toBe(
      "hone prune-debt --repo . --base-revision pinned --forfeiture no-new-findings",
    );
  });

  it("quotes a base revision that holds a space", () => {
    const command = createPruneCommand({
      base: { kind: "commit", revision: "origin/main@{1 day ago}" },
      forfeiture: "this-run",
    });

    expect(command).toBe(
      'hone prune-debt --repo . --base-revision "origin/main@{1 day ago}" --forfeiture this-run',
    );
  });

  it("passes on the check's target and forfeiture", () => {
    const command = createPruneCommand({
      base: { kind: "target", target: "trial-landing" },
      forfeiture: "this-run",
    });

    expect(command).toBe("hone prune-debt --repo . --target trial-landing --forfeiture this-run");
  });

  it("names the remote's default branch as its target", () => {
    const command = createPruneCommand({
      base: { kind: "default-branch", remote: "upstream" },
      forfeiture: undefined,
    });

    expect(command).toBe("hone prune-debt --repo . --target refs/remotes/upstream/HEAD");
  });

  it("uses the repository root when no base or forfeiture was supplied", () => {
    const command = createPruneCommand({ base: { kind: "none" }, forfeiture: undefined });

    expect(command).toBe("hone prune-debt --repo .");
  });
});
