import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type { CoveringTsconfig } from "../../../protocol/toolchain/tsconfig-coverage.ts";
import { listLooselyTyped } from "./strictness-coverage.ts";

describe("listLooselyTyped", () => {
  it("lists the files of each tsconfig that leaves a needed option off, for the rule that needs it", () => {
    const paths = everyOk({
      entries: [
        "api/a.ts",
        "web/a.ts",
        "web/b.ts",
        "old/a.ts",
        "api/tsconfig.json",
        "web/tsconfig.json",
        "old/tsconfig.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [api, web, secondWeb, old, apiConfig, webConfig, oldConfig] = paths.value;
    const webTsconfig: CoveringTsconfig = {
      file: webConfig,
      optionsOff: ["noUncheckedIndexedAccess"],
    };

    const loose = listLooselyTyped({
      rules: ["typescript/no-floating-promises", "typescript/no-unnecessary-condition"],
      tsconfigs: new Map([
        [api, { file: apiConfig, optionsOff: [] }],
        [web, webTsconfig],
        [secondWeb, webTsconfig],
        [old, { file: oldConfig, optionsOff: ["strictNullChecks", "noUncheckedIndexedAccess"] }],
      ]),
    });

    expect(loose).toEqual([
      {
        rule: "typescript/no-unnecessary-condition",
        tsconfig: "web/tsconfig.json",
        options: ["noUncheckedIndexedAccess"],
        files: ["web/a.ts", "web/b.ts"],
      },
      {
        rule: "typescript/no-unnecessary-condition",
        tsconfig: "old/tsconfig.json",
        options: ["strictNullChecks", "noUncheckedIndexedAccess"],
        files: ["old/a.ts"],
      },
    ]);
  });
});
