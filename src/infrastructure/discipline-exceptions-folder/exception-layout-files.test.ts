import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { sortInTextOrder, mapPathToRecordsFileStanding } from "./exception-layout-files.ts";

describe("sortInTextOrder", () => {
  it("orders paths by their text", () => {
    const paths = everyOk({
      entries: [
        "discipline-exceptions/file-carve-outs/cd-6.json",
        "discipline-exceptions/authorised-locations/cd-19.json",
        "discipline-exceptions/file-carve-outs/cd-19.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");

    const ordered = sortInTextOrder({ paths: paths.value });

    expect(ordered).toEqual([
      "discipline-exceptions/authorised-locations/cd-19.json",
      "discipline-exceptions/file-carve-outs/cd-19.json",
      "discipline-exceptions/file-carve-outs/cd-6.json",
    ]);
  });

  it("orders paths in code-unit order, so an upper-case name sorts before a lower-case one", () => {
    const paths = everyOk({
      entries: [
        "discipline-exceptions/file-carve-outs/alpha.json",
        "discipline-exceptions/file-carve-outs/Zeta.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");

    const ordered = sortInTextOrder({ paths: paths.value });

    expect(ordered).toEqual([
      "discipline-exceptions/file-carve-outs/Zeta.json",
      "discipline-exceptions/file-carve-outs/alpha.json",
    ]);
  });
});

describe("mapPathToRecordsFileStanding", () => {
  it.each([
    { path: "discipline-exceptions.json", standing: "records-file" },
    { path: "discipline-exceptions/file-carve-outs/cd-19.json", standing: "records-file" },
    { path: "discipline-exceptions/notes.md", standing: "other-file" },
    { path: "src/a.json", standing: "other-file" },
  ] as const)("finds $path to be a $standing", ({ path, standing }) => {
    const paths = everyOk({
      entries: [path, "discipline-exceptions.json", "discipline-exceptions"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [pathUnderTest, exceptionsFile, exceptionsFolder] = paths.value;

    const found = mapPathToRecordsFileStanding({
      path: pathUnderTest,
      exceptionsFile,
      exceptionsFolder,
    });

    expect(found).toBe(standing);
  });

  it.each([
    { path: "config/exceptions.json", standing: "records-file" },
    { path: "config/exceptions/file-carve-outs/cd-19.json", standing: "records-file" },
    { path: "config/exceptions/notes.md", standing: "other-file" },
    { path: "discipline-exceptions.json", standing: "other-file" },
    { path: "discipline-exceptions/file-carve-outs/cd-19.json", standing: "other-file" },
  ] as const)(
    "finds $path to be a $standing under the paths it is handed",
    ({ path, standing }) => {
      const paths = everyOk({
        entries: [path, "config/exceptions.json", "config/exceptions"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [pathUnderTest, exceptionsFile, exceptionsFolder] = paths.value;

      const found = mapPathToRecordsFileStanding({
        path: pathUnderTest,
        exceptionsFile,
        exceptionsFolder,
      });

      expect(found).toBe(standing);
    },
  );
});
