import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { sortInTextOrder, mapPathToRecordsFileStanding } from "./exception-layout-files.ts";

describe("sortInTextOrder", () => {
  it("orders paths by their text", () => {
    const ordered = sortInTextOrder({
      paths: [
        repoPathOf("discipline-exceptions/file-carve-outs/cd-6.json"),
        repoPathOf("discipline-exceptions/authorised-locations/cd-19.json"),
        repoPathOf("discipline-exceptions/file-carve-outs/cd-19.json"),
      ],
    });

    expect(ordered).toEqual([
      "discipline-exceptions/authorised-locations/cd-19.json",
      "discipline-exceptions/file-carve-outs/cd-19.json",
      "discipline-exceptions/file-carve-outs/cd-6.json",
    ]);
  });
});

describe("mapPathToRecordsFileStanding", () => {
  it.each([
    { path: repoPathOf("discipline-exceptions.json"), standing: "records-file" },
    {
      path: repoPathOf("discipline-exceptions/file-carve-outs/cd-19.json"),
      standing: "records-file",
    },
    { path: repoPathOf("discipline-exceptions/notes.md"), standing: "other-file" },
    { path: repoPathOf("src/a.json"), standing: "other-file" },
  ])("finds $path to be a $standing", ({ path, standing }) => {
    const found = mapPathToRecordsFileStanding({ path });

    expect(found).toBe(standing);
  });
});
