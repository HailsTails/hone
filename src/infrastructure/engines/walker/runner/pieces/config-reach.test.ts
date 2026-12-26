import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ReadConfigReferences } from "../toolchain/config-references.ts";
import { createConfigReach } from "./config-reach.ts";

describe("createConfigReach", () => {
  it("follows a nested solution, naming the root that reached each config", () => {
    const tsconfigSolution = createRepoPath("tsconfig.solution.json");
    assert(tsconfigSolution.outcome === "ok");
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigSolution.value }])
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp.value }])
      .mockReturnValueOnce([]);

    const reach = createConfigReach({
      roots: [tsconfigPath.value],
      checked: [tsconfigPath.value, tsconfigSolution.value, tsconfigApp.value],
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
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigNode = createRepoPath("tsconfig.node.json");
    assert(tsconfigNode.outcome === "ok");
    const tsconfigShared = createRepoPath("tsconfig.shared.json");
    assert(tsconfigShared.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([
        { kind: "repository", file: tsconfigApp.value },
        { kind: "repository", file: tsconfigNode.value },
      ])
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigShared.value }])
      .mockReturnValueOnce([])
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigShared.value }]);

    const reach = createConfigReach({
      roots: [tsconfigPath.value],
      checked: [tsconfigPath.value, tsconfigApp.value, tsconfigNode.value, tsconfigShared.value],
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
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp.value }])
      .mockReturnValueOnce([
        { kind: "repository", file: tsconfigPath.value },
        { kind: "repository", file: tsconfigApp.value },
      ]);

    const reach = createConfigReach({
      roots: [tsconfigPath.value],
      checked: [tsconfigPath.value, tsconfigApp.value],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map([["tsconfig.app.json", "tsconfig.json"]]),
      unresolvedReferences: new Map([
        [
          "tsconfig.app.json",
          [
            {
              kind: "reference-cycle",
              chain: ["tsconfig.json", "tsconfig.app.json", "tsconfig.json"],
            },
            {
              kind: "reference-cycle",
              chain: ["tsconfig.json", "tsconfig.app.json", "tsconfig.app.json"],
            },
          ],
        ],
      ]),
    });
  });

  it("walks a root another root reaches once, reporting its missing reference once", () => {
    const uiTsconfig = createRepoPath("packages/ui/tsconfig.json");
    assert(uiTsconfig.outcome === "ok");
    const webTsconfig = createRepoPath("apps/web/tsconfig.json");
    assert(webTsconfig.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: uiTsconfig.value }])
      .mockReturnValueOnce([{ kind: "missing", path: "packages/ui/tsconfig.lib.json" }]);

    const reach = createConfigReach({
      roots: [webTsconfig.value, uiTsconfig.value],
      checked: [webTsconfig.value, uiTsconfig.value],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map(),
      unresolvedReferences: new Map([
        [
          "packages/ui/tsconfig.json",
          [{ kind: "reference-missing", reference: "packages/ui/tsconfig.lib.json" }],
        ],
      ]),
    });
    expect(readReferences.mock.calls).toEqual([
      [{ file: "apps/web/tsconfig.json" }],
      [{ file: "packages/ui/tsconfig.json" }],
    ]);
  });

  it("skips a config outside the checked set or outside the repository without following it", () => {
    const excludedTsconfig = createRepoPath("excluded/tsconfig.json");
    assert(excludedTsconfig.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([
        { kind: "repository", file: excludedTsconfig.value },
        { kind: "outside" },
      ]);

    const reach = createConfigReach({
      roots: [tsconfigPath.value],
      checked: [tsconfigPath.value],
      readReferences,
    });

    expect(reach).toEqual({ rootsReaching: new Map(), unresolvedReferences: new Map() });
    expect(readReferences.mock.calls).toEqual([[{ file: "tsconfig.json" }]]);
  });

  it("follows a reference spelt with another case under the checked file's own spelling", () => {
    const spelt = createRepoPath("TSConfig.App.json");
    assert(spelt.outcome === "ok");
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: spelt.value }])
      .mockReturnValueOnce([]);

    const reach = createConfigReach({
      roots: [tsconfigPath.value],
      checked: [tsconfigPath.value, tsconfigApp.value],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map([["tsconfig.app.json", "tsconfig.json"]]),
      unresolvedReferences: new Map(),
    });
    expect(readReferences.mock.calls).toEqual([
      [{ file: "tsconfig.json" }],
      [{ file: "tsconfig.app.json" }],
    ]);
  });

  it("reports a reference whose case matches more than one checked file", () => {
    const spelt = createRepoPath("TSConfig.App.json");
    assert(spelt.outcome === "ok");
    const lower = createRepoPath("tsconfig.app.json");
    assert(lower.outcome === "ok");
    const upper = createRepoPath("TSCONFIG.APP.JSON");
    assert(upper.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: spelt.value }]);

    const reach = createConfigReach({
      roots: [tsconfigPath.value],
      checked: [tsconfigPath.value, lower.value, upper.value],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map(),
      unresolvedReferences: new Map([
        [
          "tsconfig.json",
          [
            {
              kind: "reference-ambiguous",
              reference: "TSConfig.App.json",
              matches: ["tsconfig.app.json", "TSCONFIG.APP.JSON"],
            },
          ],
        ],
      ]),
    });
  });

  it("follows a reference spelt exactly as one of two checked files that differ only by case", () => {
    const upper = createRepoPath("TSConfig.App.json");
    assert(upper.outcome === "ok");
    const lower = createRepoPath("tsconfig.app.json");
    assert(lower.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: upper.value }])
      .mockReturnValueOnce([]);

    const reach = createConfigReach({
      roots: [tsconfigPath.value],
      checked: [tsconfigPath.value, upper.value, lower.value],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map([["TSConfig.App.json", "tsconfig.json"]]),
      unresolvedReferences: new Map(),
    });
  });
});
