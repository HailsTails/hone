import { describe, expect, it, vi } from "vitest";

import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import type { CompilerOptionsResolution } from "./compiler-options-resolution.ts";
import { createConfigReach } from "./config-reach.ts";

describe("createConfigReach", () => {
  it("follows a nested solution, naming the root that reached each config", () => {
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([{ kind: "repository", file: repoPathOf("tsconfig.solution.json") }])
      .mockReturnValueOnce([{ kind: "repository", file: repoPathOf("tsconfig.app.json") }])
      .mockReturnValueOnce([]);

    const reach = createConfigReach({
      roots: [repoPathOf("tsconfig.json")],
      checked: [
        repoPathOf("tsconfig.json"),
        repoPathOf("tsconfig.solution.json"),
        repoPathOf("tsconfig.app.json"),
      ],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map([
        ["tsconfig.solution.json", "tsconfig.json"],
        ["tsconfig.app.json", "tsconfig.json"],
      ]),
      unresolvedReferences: new Map(),
    });
    expect(readReferences.mock.calls).toEqual([
      [{ file: "tsconfig.json" }],
      [{ file: "tsconfig.solution.json" }],
      [{ file: "tsconfig.app.json" }],
    ]);
  });

  it("reads a config two references reach once, and reports no cycle for a diamond", () => {
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([
        { kind: "repository", file: repoPathOf("tsconfig.app.json") },
        { kind: "repository", file: repoPathOf("tsconfig.node.json") },
      ])
      .mockReturnValueOnce([{ kind: "repository", file: repoPathOf("tsconfig.shared.json") }])
      .mockReturnValueOnce([])
      .mockReturnValueOnce([{ kind: "repository", file: repoPathOf("tsconfig.shared.json") }]);

    const reach = createConfigReach({
      roots: [repoPathOf("tsconfig.json")],
      checked: [
        repoPathOf("tsconfig.json"),
        repoPathOf("tsconfig.app.json"),
        repoPathOf("tsconfig.node.json"),
        repoPathOf("tsconfig.shared.json"),
      ],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map([
        ["tsconfig.app.json", "tsconfig.json"],
        ["tsconfig.shared.json", "tsconfig.json"],
        ["tsconfig.node.json", "tsconfig.json"],
      ]),
      unresolvedReferences: new Map(),
    });
    expect(readReferences.mock.calls).toEqual([
      [{ file: "tsconfig.json" }],
      [{ file: "tsconfig.app.json" }],
      [{ file: "tsconfig.shared.json" }],
      [{ file: "tsconfig.node.json" }],
    ]);
  });

  it("reports a reference that closes a cycle on the config that holds it", () => {
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([{ kind: "repository", file: repoPathOf("tsconfig.app.json") }])
      .mockReturnValueOnce([
        { kind: "repository", file: repoPathOf("tsconfig.json") },
        { kind: "repository", file: repoPathOf("tsconfig.app.json") },
      ]);

    const reach = createConfigReach({
      roots: [repoPathOf("tsconfig.json")],
      checked: [repoPathOf("tsconfig.json"), repoPathOf("tsconfig.app.json")],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map([["tsconfig.app.json", "tsconfig.json"]]),
      unresolvedReferences: new Map([
        [
          "tsconfig.app.json",
          [
            "reference tsconfig.json forms a cycle: tsconfig.json, tsconfig.app.json, tsconfig.json",
            "reference tsconfig.app.json forms a cycle: tsconfig.json, tsconfig.app.json, tsconfig.app.json",
          ],
        ],
      ]),
    });
  });

  it("walks a root another root reaches once, reporting its missing reference once", () => {
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([{ kind: "repository", file: repoPathOf("packages/ui/tsconfig.json") }])
      .mockReturnValueOnce([{ kind: "missing", path: "packages/ui/tsconfig.lib.json" }]);

    const reach = createConfigReach({
      roots: [repoPathOf("apps/web/tsconfig.json"), repoPathOf("packages/ui/tsconfig.json")],
      checked: [repoPathOf("apps/web/tsconfig.json"), repoPathOf("packages/ui/tsconfig.json")],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map(),
      unresolvedReferences: new Map([
        ["packages/ui/tsconfig.json", ["reference packages/ui/tsconfig.lib.json is missing"]],
      ]),
    });
    expect(readReferences.mock.calls).toEqual([
      [{ file: "apps/web/tsconfig.json" }],
      [{ file: "packages/ui/tsconfig.json" }],
    ]);
  });

  it("skips a config outside the checked set or outside the repository without following it", () => {
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([
        { kind: "repository", file: repoPathOf("excluded/tsconfig.json") },
        { kind: "outside" },
      ]);

    const reach = createConfigReach({
      roots: [repoPathOf("tsconfig.json")],
      checked: [repoPathOf("tsconfig.json")],
      readReferences,
    });

    expect(reach).toEqual({ rootsReaching: new Map(), unresolvedReferences: new Map() });
    expect(readReferences.mock.calls).toEqual([[{ file: "tsconfig.json" }]]);
  });
});
