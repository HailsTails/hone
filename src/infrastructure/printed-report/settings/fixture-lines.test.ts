import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { mapRemovedFixtureToLine, mapUnmatchedFixtureToText } from "./fixture-lines.ts";

describe("mapUnmatchedFixtureToText", () => {
  it("names the folders whose entry lists a name that matches nothing", () => {
    const paths = { web: "web", server: "server" };
    assert(areRepoPaths(paths));

    const text = mapUnmatchedFixtureToText({
      folders: [paths.web, paths.server],
      name: "test-data",
    });

    expect(text).toMatch(/^fixtures of web and server\b.*\btest-data\b/u);
  });

  it("names the repository root among the folders of an entry that lists others too", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const text = mapUnmatchedFixtureToText({ folders: [".", paths.web], name: "test-data" });

    expect(text).toMatch(/^fixtures of \. and web\b/u);
  });
});

describe("mapRemovedFixtureToLine", () => {
  it("names the fixtures entry prune-debt removed", () => {
    const line = mapRemovedFixtureToLine({ fixture: { folders: ["."], name: "test-data" } });

    expect(line).toMatch(/^hone\.config\.json fixtures test-data removed\b/u);
  });

  it("names the folder whose entry prune-debt removed it from", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const line = mapRemovedFixtureToLine({ fixture: { folders: [paths.web], name: "test-data" } });

    expect(line).toMatch(/^hone\.config\.json fixtures of web test-data removed\b/u);
  });
});
