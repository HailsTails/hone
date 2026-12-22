import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { everyOk } from "./every-ok.ts";
import { createNestedRepositories } from "./nested-repositories.ts";

describe("createNestedRepositories", () => {
  it("names each folder below the root that tracks its own hone.config.json", () => {
    const tracked = everyOk({
      entries: [
        "hone.config.json",
        "packages/web/hone.config.json",
        "packages/web/src/basket.ts",
        "packages/api/hone.config.json",
        "src/basket.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");

    const nested = createNestedRepositories({
      tracked: tracked.value,
      settingsFile: "hone.config.json",
    });

    expect(nested).toEqual(["packages/web", "packages/api"]);
  });

  it("names only the outermost folder when one with its own settings sits inside another", () => {
    const tracked = everyOk({
      entries: ["packages/web/hone.config.json", "packages/web/tools/hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");

    const nested = createNestedRepositories({
      tracked: tracked.value,
      settingsFile: "hone.config.json",
    });

    expect(nested).toEqual(["packages/web"]);
  });

  it("names no folder for a file that only ends with the settings file's name", () => {
    const old = createRepoPath("packages/web/old-hone.config.json");
    assert(old.outcome === "ok");

    const nested = createNestedRepositories({
      tracked: [old.value],
      settingsFile: "hone.config.json",
    });

    expect(nested).toEqual([]);
  });

  it("names folders by the settings file it is given", () => {
    const tracked = everyOk({
      entries: [
        "packages/web/hone.config.json",
        "packages/api/disciplines.json",
        "packages/api/src/basket.ts",
      ] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");

    const nested = createNestedRepositories({
      tracked: tracked.value,
      settingsFile: "disciplines.json",
    });

    expect(nested).toEqual(["packages/api"]);
  });
});
