import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import type { CoveringTsconfig } from "../../../protocol/toolchain/tsconfig-coverage.ts";
import { listLooselyTyped } from "./strictness-coverage.ts";

describe("listLooselyTyped", () => {
  it("lists the files of each tsconfig that leaves a needed option off, for the rule that needs it", () => {
    const paths = {
      api: "api/a.ts",
      web: "web/a.ts",
      secondWeb: "web/b.ts",
      old: "old/a.ts",
      apiConfig: "api/tsconfig.json",
      webConfig: "web/tsconfig.json",
      oldConfig: "old/tsconfig.json",
    };
    assert(areRepoPaths(paths));
    const { api, web, secondWeb, old, apiConfig, webConfig, oldConfig } = paths;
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
