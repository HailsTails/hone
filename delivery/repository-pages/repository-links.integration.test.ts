import { assert, describe, expect, it } from "vitest";

import { DOC_SECTIONS } from "../../src/domain/report/doc-section.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultGitPort } from "../../src/infrastructure/git/git-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { listDeadLinks, listUnresolvedDocSections } from "../packaging/building/package-guards.ts";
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

describe("the pages Git tracks in this repository", () => {
  it("hold each section a message points at", () => {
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

    const unresolved = listUnresolvedDocSections({
      pages: read.value.pages,
      sections: DOC_SECTIONS,
    });

    expect(unresolved).toEqual([]);
  });
});
