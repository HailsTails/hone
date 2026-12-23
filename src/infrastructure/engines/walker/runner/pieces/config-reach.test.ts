import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type { ReadConfigReferences } from "../toolchain/config-references.ts";
import { createConfigReach } from "./config-reach.ts";

describe("createConfigReach", () => {
  it("follows a nested solution, naming the root that reached each config", () => {
    const paths = everyOk({
      entries: ["tsconfig.solution.json", "tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigSolution, tsconfigApp, tsconfigPath] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigSolution }])
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp }])
      .mockReturnValueOnce([]);

    const reach = createConfigReach({
      roots: [tsconfigPath],
      checked: [tsconfigPath, tsconfigSolution, tsconfigApp],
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
    const paths = everyOk({
      entries: [
        "tsconfig.app.json",
        "tsconfig.node.json",
        "tsconfig.shared.json",
        "tsconfig.json",
      ] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigApp, tsconfigNode, tsconfigShared, tsconfigPath] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([
        { kind: "repository", file: tsconfigApp },
        { kind: "repository", file: tsconfigNode },
      ])
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigShared }])
      .mockReturnValueOnce([])
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigShared }]);

    const reach = createConfigReach({
      roots: [tsconfigPath],
      checked: [tsconfigPath, tsconfigApp, tsconfigNode, tsconfigShared],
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
    const paths = everyOk({
      entries: ["tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigApp, tsconfigPath] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp }])
      .mockReturnValueOnce([
        { kind: "repository", file: tsconfigPath },
        { kind: "repository", file: tsconfigApp },
      ]);

    const reach = createConfigReach({
      roots: [tsconfigPath],
      checked: [tsconfigPath, tsconfigApp],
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
    const paths = everyOk({
      entries: ["packages/ui/tsconfig.json", "apps/web/tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [uiTsconfig, webTsconfig] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: uiTsconfig }])
      .mockReturnValueOnce([{ kind: "missing", path: "packages/ui/tsconfig.lib.json" }]);

    const reach = createConfigReach({
      roots: [webTsconfig, uiTsconfig],
      checked: [webTsconfig, uiTsconfig],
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
    const paths = everyOk({
      entries: ["excluded/tsconfig.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [excludedTsconfig, tsconfigPath] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: excludedTsconfig }, { kind: "outside" }]);

    const reach = createConfigReach({
      roots: [tsconfigPath],
      checked: [tsconfigPath],
      readReferences,
    });

    expect(reach).toEqual({ rootsReaching: new Map(), unresolvedReferences: new Map() });
    expect(readReferences.mock.calls).toEqual([[{ file: "tsconfig.json" }]]);
  });

  it("follows a reference spelt with another case under the checked file's own spelling", () => {
    const paths = everyOk({
      entries: ["TSConfig.App.json", "tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [spelt, tsconfigApp, tsconfigPath] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: spelt }])
      .mockReturnValueOnce([]);

    const reach = createConfigReach({
      roots: [tsconfigPath],
      checked: [tsconfigPath, tsconfigApp],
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
    const paths = everyOk({
      entries: [
        "TSConfig.App.json",
        "tsconfig.app.json",
        "TSCONFIG.APP.JSON",
        "tsconfig.json",
      ] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [spelt, lower, upper, tsconfigPath] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: spelt }]);

    const reach = createConfigReach({
      roots: [tsconfigPath],
      checked: [tsconfigPath, lower, upper],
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
    const paths = everyOk({
      entries: ["TSConfig.App.json", "tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [upper, lower, tsconfigPath] = paths.value;
    const readReferences = vi
      .fn<ReadConfigReferences>()
      .mockReturnValueOnce([{ kind: "repository", file: upper }])
      .mockReturnValueOnce([]);

    const reach = createConfigReach({
      roots: [tsconfigPath],
      checked: [tsconfigPath, upper, lower],
      readReferences,
    });

    expect(reach).toEqual({
      rootsReaching: new Map([["TSConfig.App.json", "tsconfig.json"]]),
      unresolvedReferences: new Map(),
    });
  });
});
