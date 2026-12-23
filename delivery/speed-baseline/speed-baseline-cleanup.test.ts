import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { BaselineCheckoutPort } from "./baseline-checkout-port.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import { removeSpeedSides } from "./speed-baseline-cleanup.ts";
import type { TargetCopyPort } from "./target-copy-port.ts";

describe("removeSpeedSides", () => {
  it("removes the installs in reverse, then the checkouts, keeping the folder of a checkout git still holds", () => {
    const roots = everyOk({
      entries: [
        "/work/baseline",
        "/work/large-repo",
        "/work/install/baseline",
        "/work/install/head",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, repoRoot, installedBaseline, installedHead] = roots.value;
    const copiesRemove = vi
      .fn<TargetCopyPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const checkoutsRemove = vi.fn<BaselineCheckoutPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "baseline-unremoved",
        directory: baseline,
        command: { kind: "exited", status: 128, output: "fatal" },
      },
    });

    const directoriesRemove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const leftovers = removeSpeedSides({
      ports: {
        copies: { remove: copiesRemove },
        checkouts: { remove: checkoutsRemove },
        directories: { remove: directoriesRemove },
      },
      repo: repoRoot,
      installs: [installedBaseline, installedHead],
      checkouts: [baseline],
    });

    expect({
      leftovers,
      copies: copiesRemove.mock.calls,
      folders: directoriesRemove.mock.calls,
    }).toEqual({
      leftovers: [
        {
          kind: "baseline-unremoved",
          directory: "/work/baseline",
          command: { kind: "exited", status: 128, output: "fatal" },
        },
      ],
      copies: [
        [{ repo: "/work/large-repo", directory: "/work/install/head" }],
        [{ repo: "/work/large-repo", directory: "/work/install/baseline" }],
      ],
      folders: [[{ directory: "/work/install/head" }], [{ directory: "/work/install/baseline" }]],
    });
  });

  it("removes a checkout's folder once git let it go, reporting one it could not remove", () => {
    const roots = everyOk({
      entries: ["/work/baseline", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, repoRoot] = roots.value;

    const leftovers = removeSpeedSides({
      ports: {
        copies: { remove: vi.fn<TargetCopyPort["remove"]>() },
        checkouts: {
          remove: vi
            .fn<BaselineCheckoutPort["remove"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        directories: {
          remove: vi.fn<DirectoryRemovalPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "directory-unremoved",
              directory: baseline,
              detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
            },
          }),
        },
      },
      repo: repoRoot,
      installs: [],
      checkouts: [baseline],
    });

    expect(leftovers).toEqual([
      {
        kind: "directory-unremoved",
        directory: "/work/baseline",
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
    ]);
  });
});
