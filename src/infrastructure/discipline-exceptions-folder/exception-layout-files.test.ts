import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { sortInTextOrder, mapPathToRecordsFileStanding } from "./exception-layout-files.ts";

const DEFAULT_FILE = "discipline-exceptions.json";
const DEFAULT_FOLDER = "discipline-exceptions";
const CONFIG_FILE = "config/exceptions.json";
const CONFIG_FOLDER = "config/exceptions";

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
});

describe("mapPathToRecordsFileStanding", () => {
  it.each([
    { path: "discipline-exceptions.json", standing: "records-file" },
    { path: "discipline-exceptions/file-carve-outs/cd-19.json", standing: "records-file" },
    { path: "discipline-exceptions/notes.md", standing: "other-file" },
    { path: "src/a.json", standing: "other-file" },
  ] as const)("finds $path to be a $standing", ({ path, standing }) => {
    const pathUnderTest = createRepoPath(path);
    assert(pathUnderTest.outcome === "ok");
    const exceptionsFile = createRepoPath(DEFAULT_FILE);
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath(DEFAULT_FOLDER);
    assert(exceptionsFolder.outcome === "ok");

    const found = mapPathToRecordsFileStanding({
      path: pathUnderTest.value,
      exceptionsFile: exceptionsFile.value,
      exceptionsFolder: exceptionsFolder.value,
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
      const pathUnderTest = createRepoPath(path);
      assert(pathUnderTest.outcome === "ok");
      const exceptionsFile = createRepoPath(CONFIG_FILE);
      assert(exceptionsFile.outcome === "ok");
      const exceptionsFolder = createRepoPath(CONFIG_FOLDER);
      assert(exceptionsFolder.outcome === "ok");

      const found = mapPathToRecordsFileStanding({
        path: pathUnderTest.value,
        exceptionsFile: exceptionsFile.value,
        exceptionsFolder: exceptionsFolder.value,
      });

      expect(found).toBe(standing);
    },
  );
});
