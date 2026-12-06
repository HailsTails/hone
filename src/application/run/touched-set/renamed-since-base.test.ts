import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { renamedSinceBaseOf } from "./renamed-since-base.ts";

describe("renamedSinceBaseOf", () => {
  it("gives the renames git saw since the base revision", () => {
    const cartFile = createRepoPath("src/cart.ts");
    assert(cartFile.outcome === "ok");
    const basketFile = createRepoPath("src/basket.ts");
    assert(basketFile.outcome === "ok");

    const renamedSince = vi.fn<GitPort["renamedSince"]>().mockReturnValue({
      outcome: "ok",
      value: new Map([[cartFile.value, { basePath: basketFile.value, content: "unchanged" }]]),
    });
    const renamedSinceBase = renamedSinceBaseOf({
      repoRoot: absoluteRootOf("/repo"),
      baseRevision: "origin/main",
      git: { renamedSince },
    });

    expect(renamedSinceBase).toEqual({
      measured: "yes",
      renamed: new Map([[cartFile.value, { basePath: basketFile.value, content: "unchanged" }]]),
    });
    expect(renamedSince).toHaveBeenCalledExactlyOnceWith({
      repoRoot: absoluteRootOf("/repo"),
      baseRevision: "origin/main",
    });
  });

  it("leaves the base unmeasured, carrying git's message, when git cannot list the renames", () => {
    const renamedSinceBase = renamedSinceBaseOf({
      repoRoot: absoluteRootOf("/repo"),
      baseRevision: "origin/main",
      git: {
        renamedSince: vi.fn<GitPort["renamedSince"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "git-failed", command: "git diff", detail: "fatal: bad revision" },
        }),
      },
    });

    expect(renamedSinceBase).toEqual({
      measured: "no",
      base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
    });
  });

  it("asks git nothing and leaves the base unmeasured when no base revision is given", () => {
    const renamedSince = vi.fn<GitPort["renamedSince"]>();
    const renamedSinceBase = renamedSinceBaseOf({
      repoRoot: absoluteRootOf("/repo"),
      baseRevision: undefined,
      git: { renamedSince },
    });

    expect(renamedSinceBase).toEqual({ measured: "no", base: { state: "not-given" } });
    expect(renamedSince).not.toHaveBeenCalled();
  });
});
