import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../src/domain/repository/repo-path.ts";
import { mapPageToBlocks, type PageBlocks } from "./page-blocks.ts";

type PageRow = {
  readonly name: string;
  readonly text: string;
  readonly expected: PageBlocks;
};

describe("mapPageToBlocks", () => {
  it.each<PageRow>([
    {
      name: "the first block as the before block and each later one as an after block",
      text: "# A short-circuit\n\n```ts\na && b;\n```\nAssert it:\n\n```ts\nassert(a);\n```\n\n```ts\nassert.isDefined(a);\n```\n",
      expected: {
        before: { kind: "typescript", source: "a && b;\n" },
        after: [
          { kind: "typescript", source: "assert(a);\n" },
          { kind: "typescript", source: "assert.isDefined(a);\n" },
        ],
        misnamedFiles: [],
      },
    },
    {
      name: "no block where the page shows none",
      text: "# Merging objects\n\nWrite the object out.\n",
      expected: { before: undefined, after: [], misnamedFiles: [] },
    },
    {
      name: "a block with Windows line ends",
      text: "# A ternary\r\n\r\n```ts\r\na ? b : c;\r\n```\r\n",
      expected: {
        before: { kind: "typescript", source: "a ? b : c;\n" },
        after: [],
        misnamedFiles: [],
      },
    },
    {
      name: "a config block without a file name as no block, and one whose name is not a repository path as misnamed",
      text: '# Settings\n\n```jsonc\n{ "strict": true }\n```\n\n```jsonc ../tsconfig.json\n{}\n```\n',
      expected: { before: undefined, after: [], misnamedFiles: ["../tsconfig.json"] },
    },
  ])("reads $name", ({ text, expected }) => {
    const blocks = mapPageToBlocks({ text });

    expect(blocks).toEqual(expected);
  });

  it("reads named config blocks with only blank lines between them as one disk, and prose as starting the next", () => {
    const rootConfig = createRepoPath("tsconfig.json");
    const appConfig = createRepoPath("tsconfig.app.json");
    assert(rootConfig.outcome === "ok");
    assert(appConfig.outcome === "ok");
    const text =
      '# A reference cycle\n\n```jsonc tsconfig.json\n{ "references": [{ "path": "./tsconfig.app.json" }] }\n```\n\n```jsonc tsconfig.app.json\n{ "references": [{ "path": "./tsconfig.json" }] }\n```\nBreak the cycle:\n\n```jsonc tsconfig.json\n{ "files": [] }\n```\n';

    const blocks = mapPageToBlocks({ text });

    expect(blocks).toEqual({
      before: {
        kind: "configs",
        files: [
          {
            file: rootConfig.value,
            text: '{ "references": [{ "path": "./tsconfig.app.json" }] }\n',
          },
          { file: appConfig.value, text: '{ "references": [{ "path": "./tsconfig.json" }] }\n' },
        ],
      },
      after: [{ kind: "configs", files: [{ file: rootConfig.value, text: '{ "files": [] }\n' }] }],
      misnamedFiles: [],
    });
  });

  it("keeps apart two named config blocks with a misnamed one between them", () => {
    const rootConfig = createRepoPath("tsconfig.json");
    const appConfig = createRepoPath("tsconfig.app.json");
    assert(rootConfig.outcome === "ok");
    assert(appConfig.outcome === "ok");
    const text =
      "```jsonc tsconfig.json\n{}\n```\n\n```jsonc ../tsconfig.json\n{}\n```\n\n```jsonc tsconfig.app.json\n{}\n```\n";

    const blocks = mapPageToBlocks({ text });

    expect(blocks).toEqual({
      before: { kind: "configs", files: [{ file: rootConfig.value, text: "{}\n" }] },
      after: [{ kind: "configs", files: [{ file: appConfig.value, text: "{}\n" }] }],
      misnamedFiles: ["../tsconfig.json"],
    });
  });
});
