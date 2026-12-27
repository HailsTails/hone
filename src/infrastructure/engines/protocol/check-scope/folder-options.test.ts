import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { createFolderGroups } from "./folder-options.ts";

describe("createFolderGroups", () => {
  it("keeps every entry together, with the rules as given, when no rule has folder options", () => {
    const paths = { button: "web/button.ts", server: "server/index.ts" };
    assert(areRepoPaths(paths));
    const entries = [{ file: paths.button }, { file: paths.server }];
    const rules = [{ id: "filename-case", options: ["kebab"] }];

    const groups = createFolderGroups({ entries, rules });

    expect(groups).toEqual([{ entries, rules }]);
  });

  it("puts the entries of every place that gives the rules the same options together", () => {
    const paths = { web: "web", ui: "ui", docs: "docs", page: "web/page.ts", button: "ui/a.ts" };
    const others = { guide: "docs/guide.ts", server: "server.ts" };
    assert(areRepoPaths(paths));
    assert(areRepoPaths(others));
    const folderOptions = [
      { folder: paths.web, options: ["camel"] },
      { folder: paths.docs, options: ["kebab"] },
      { folder: paths.ui, options: ["camel"] },
    ];

    const groups = createFolderGroups({
      entries: [
        { file: paths.page },
        { file: others.guide },
        { file: paths.button },
        { file: others.server },
      ],
      rules: [{ id: "filename-case", options: ["kebab"], folderOptions }],
    });

    expect(groups).toEqual([
      {
        entries: [{ file: "web/page.ts" }, { file: "ui/a.ts" }],
        rules: [{ id: "filename-case", options: ["camel"], folderOptions }],
      },
      {
        entries: [{ file: "docs/guide.ts" }, { file: "server.ts" }],
        rules: [{ id: "filename-case", options: ["kebab"], folderOptions }],
      },
    ]);
  });

  it("keeps apart two folders that differ only in the options of a later rule", () => {
    const paths = { web: "web", ui: "ui", page: "web/page.ts", button: "ui/button.ts" };
    assert(areRepoPaths(paths));
    const folderOptions = [{ folder: paths.ui, options: [3] }];

    const groups = createFolderGroups({
      entries: [{ file: paths.page }, { file: paths.button }],
      rules: [
        { id: "filename-case", options: ["kebab"] },
        { id: "max-params", options: [2], folderOptions },
      ],
    });

    expect(groups).toEqual([
      {
        entries: [{ file: "web/page.ts" }],
        rules: [
          { id: "filename-case", options: ["kebab"] },
          { id: "max-params", options: [2], folderOptions },
        ],
      },
      {
        entries: [{ file: "ui/button.ts" }],
        rules: [
          { id: "filename-case", options: ["kebab"] },
          { id: "max-params", options: [3], folderOptions },
        ],
      },
    ]);
  });

  it("puts the entries of each deepest listed folder together, with the options that folder gives a rule", () => {
    const paths = {
      web: "web",
      ui: "web/ui",
      page: "web/page.ts",
      button: "web/ui/button.ts",
      server: "server/index.ts",
      form: "web/form.ts",
    };
    assert(areRepoPaths(paths));
    const folderOptions = [
      { folder: paths.web, options: ["camel"] },
      { folder: paths.ui, options: ["pascal"] },
    ];

    const groups = createFolderGroups({
      entries: [
        { file: paths.page },
        { file: paths.button },
        { file: paths.server },
        { file: paths.form },
      ],
      rules: [
        { id: "filename-case", options: ["kebab"], folderOptions },
        { id: "max-params", options: [2] },
      ],
    });

    expect(groups).toEqual([
      {
        entries: [{ file: "web/page.ts" }, { file: "web/form.ts" }],
        rules: [
          { id: "filename-case", options: ["camel"], folderOptions },
          { id: "max-params", options: [2] },
        ],
      },
      {
        entries: [{ file: "web/ui/button.ts" }],
        rules: [
          { id: "filename-case", options: ["pascal"], folderOptions },
          { id: "max-params", options: [2] },
        ],
      },
      {
        entries: [{ file: "server/index.ts" }],
        rules: [
          { id: "filename-case", options: ["kebab"], folderOptions },
          { id: "max-params", options: [2] },
        ],
      },
    ]);
  });
});
