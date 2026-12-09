import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { deadLinksOf } from "../packaging/building/package-guards.ts";
import { readRepositoryPages } from "./repository-pages.ts";

describe("the links in this repository's own pages", () => {
  it("open a file or folder that is in the repository", () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", ".."] }),
    );
    const read = readRepositoryPages({
      repoRoot,
      directory: createDefaultDirectoryPort({}),
      directoryTree: createDefaultDirectoryTreePort({}),
      fileText: createDefaultFileTextPort({}),
      path,
    });
    assert(read.outcome === "ok", "the repository's pages read");

    const dead = deadLinksOf(read.value);

    expect(dead).toEqual([]);
  });
});
