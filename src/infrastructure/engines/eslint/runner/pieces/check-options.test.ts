import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { readEslintCheckOptions, readEslintFolderOptions } from "./check-options.ts";

describe("readEslintCheckOptions", () => {
  it("maps Hone's parameter policy to ESLint's rule arguments", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;

    const options = readEslintCheckOptions({
      edition,
      settings: { pluginModule: "max-params.ts", pluginNamespace: "hone", rule: "max-params" },
      checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
    });

    expect(options).toEqual([{ max: 2, countVoidThis: true }]);
  });
});

describe("readEslintFolderOptions", () => {
  it("gives each folder ESLint's arguments for the casings chosen there", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const options = readEslintFolderOptions({
      folderOptions: [
        { folder: ".", checkOptions: { kind: "filename-case", casings: ["snake_case"] } },
        {
          folder: paths.web,
          checkOptions: { kind: "filename-case", casings: ["camelCase", "PascalCase"] },
        },
      ],
    });

    expect(options).toEqual([
      { folder: ".", options: [{ casings: ["snake_case"] }] },
      { folder: "web", options: [{ casings: ["camelCase", "PascalCase"] }] },
    ]);
  });

  it("gives none for a check with no folder options", () => {
    const options = readEslintFolderOptions({});

    expect(options).toEqual([]);
  });
});
