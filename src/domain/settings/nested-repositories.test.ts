import { describe, expect, it } from "vitest";

import { repoPathOf } from "../repository/repo-path-of.ts";
import { createNestedRepositories } from "./nested-repositories.ts";

describe("createNestedRepositories", () => {
  it("names each folder below the root that tracks its own hone.config.json", () => {
    const tracked = [
      repoPathOf("hone.config.json"),
      repoPathOf("packages/web/hone.config.json"),
      repoPathOf("packages/web/src/basket.ts"),
      repoPathOf("packages/api/hone.config.json"),
      repoPathOf("src/basket.ts"),
    ];

    const nested = createNestedRepositories({ tracked });

    expect(nested).toEqual([repoPathOf("packages/web"), repoPathOf("packages/api")]);
  });

  it("names only the outermost folder when one with its own settings sits inside another", () => {
    const tracked = [
      repoPathOf("packages/web/hone.config.json"),
      repoPathOf("packages/web/tools/hone.config.json"),
    ];

    const nested = createNestedRepositories({ tracked });

    expect(nested).toEqual([repoPathOf("packages/web")]);
  });

  it("names no folder for a file that only ends with the settings file's name", () => {
    const tracked = [repoPathOf("packages/web/old-hone.config.json")];

    const nested = createNestedRepositories({ tracked });

    expect(nested).toEqual([]);
  });
});
