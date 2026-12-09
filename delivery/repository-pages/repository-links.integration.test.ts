import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultGitPort } from "../../src/infrastructure/git/git-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { listDeadLinks } from "../packaging/building/package-guards.ts";
import { readRepositoryPages } from "./repository-pages.ts";

describe("the links in the pages Git tracks in this repository", () => {
  it("open a file or folder Git tracks", () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", ".."] }),
    );
    const read = readRepositoryPages({
      repoRoot,
      git: createDefaultGitPort(),
      fileText: createDefaultFileTextPort({}),
      path,
    });
    assert(read.outcome === "ok", "the repository's pages read");

    const dead = listDeadLinks(read.value);

    expect(dead).toEqual([]);
  });
});
