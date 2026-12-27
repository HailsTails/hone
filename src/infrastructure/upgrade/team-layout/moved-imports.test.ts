import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createMovedImportsRewrite } from "./moved-imports.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

const FOLDER = "acme/mechanisms/eslint/ACME-1";

const DRAFT = "acme/mechanisms/eslint/ACME-1/draft.ts";

const DRAFT_MOVED_TO = "acme/engines/eslint/direct-console/draft-calls/draft.ts";

describe("createMovedImportsRewrite", () => {
  it.each([
    {
      name: "a .tsx file named without its extension",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/view.tsx",
        "acme/engines/eslint/direct-console/console-calls/forms/view.tsx",
      ],
      text: 'import "./forms/view";\n',
      sites: [{ site: "literal", text: "./forms/view", start: 8, end: 20, line: 1 }],
      rewritten: 'import "../console-calls/forms/view";\n',
    },
    {
      name: "a .d.ts file named without its extension",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/types.d.ts",
        "acme/engines/eslint/direct-console/console-calls/forms/types.d.ts",
      ],
      text: 'import type { Shape } from "./forms/types";\n',
      sites: [{ site: "literal", text: "./forms/types", start: 28, end: 41, line: 1 }],
      rewritten: 'import type { Shape } from "../console-calls/forms/types";\n',
    },
    {
      name: "a .js file named without its extension",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/legacy.js",
        "acme/engines/eslint/direct-console/console-calls/forms/legacy.js",
      ],
      text: 'import "./forms/legacy";\n',
      sites: [{ site: "literal", text: "./forms/legacy", start: 8, end: 22, line: 1 }],
      rewritten: 'import "../console-calls/forms/legacy";\n',
    },
    {
      name: "a .jsx file named without its extension",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/widget.jsx",
        "acme/engines/eslint/direct-console/console-calls/forms/widget.jsx",
      ],
      text: 'import "./forms/widget";\n',
      sites: [{ site: "literal", text: "./forms/widget", start: 8, end: 22, line: 1 }],
      rewritten: 'import "../console-calls/forms/widget";\n',
    },
    {
      name: "a folder's index.tsx",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/tsx-index/index.tsx",
        "acme/engines/eslint/direct-console/console-calls/forms/tsx-index/index.tsx",
      ],
      text: 'import "./forms/tsx-index";\n',
      sites: [{ site: "literal", text: "./forms/tsx-index", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/tsx-index";\n',
    },
    {
      name: "a folder's index.d.ts",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/dts-index/index.d.ts",
        "acme/engines/eslint/direct-console/console-calls/forms/dts-index/index.d.ts",
      ],
      text: 'import "./forms/dts-index";\n',
      sites: [{ site: "literal", text: "./forms/dts-index", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/dts-index";\n',
    },
    {
      name: "a folder's index.js",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/js-index/index.js",
        "acme/engines/eslint/direct-console/console-calls/forms/js-index/index.js",
      ],
      text: 'import "./forms/js-index";\n',
      sites: [{ site: "literal", text: "./forms/js-index", start: 8, end: 24, line: 1 }],
      rewritten: 'import "../console-calls/forms/js-index";\n',
    },
    {
      name: "a folder's index.jsx",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/jsx-index/index.jsx",
        "acme/engines/eslint/direct-console/console-calls/forms/jsx-index/index.jsx",
      ],
      text: 'import "./forms/jsx-index";\n',
      sites: [{ site: "literal", text: "./forms/jsx-index", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/jsx-index";\n',
    },
    {
      name: "a .ts file named by the .js it emits",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/source.ts",
        "acme/engines/eslint/direct-console/console-calls/forms/source.ts",
      ],
      text: 'import "./forms/source.js";\n',
      sites: [{ site: "literal", text: "./forms/source.js", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/source.js";\n',
    },
    {
      name: "a .tsx file named by the .js it emits",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/view.tsx",
        "acme/engines/eslint/direct-console/console-calls/forms/view.tsx",
      ],
      text: 'import "./forms/view.js";\n',
      sites: [{ site: "literal", text: "./forms/view.js", start: 8, end: 23, line: 1 }],
      rewritten: 'import "../console-calls/forms/view.js";\n',
    },
    {
      name: "a .mts file named by the .mjs it emits",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/module.mts",
        "acme/engines/eslint/direct-console/console-calls/forms/module.mts",
      ],
      text: 'import "./forms/module.mjs";\n',
      sites: [{ site: "literal", text: "./forms/module.mjs", start: 8, end: 26, line: 1 }],
      rewritten: 'import "../console-calls/forms/module.mjs";\n',
    },
    {
      name: "a .cts file named by the .cjs it emits",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/common.cts",
        "acme/engines/eslint/direct-console/console-calls/forms/common.cts",
      ],
      text: 'import "./forms/common.cjs";\n',
      sites: [{ site: "literal", text: "./forms/common.cjs", start: 8, end: 26, line: 1 }],
      rewritten: 'import "../console-calls/forms/common.cjs";\n',
    },
    {
      name: "a .tsx file named by the .jsx it emits",
      move: [
        "acme/mechanisms/eslint/ACME-1/forms/view.tsx",
        "acme/engines/eslint/direct-console/console-calls/forms/view.tsx",
      ],
      text: 'import "./forms/view.jsx";\n',
      sites: [{ site: "literal", text: "./forms/view.jsx", start: 8, end: 24, line: 1 }],
      rewritten: 'import "../console-calls/forms/view.jsx";\n',
    },
    {
      name: "a sibling that moves into the same check",
      move: [
        "acme/mechanisms/eslint/ACME-1/sibling.ts",
        "acme/engines/eslint/direct-console/draft-calls/sibling.ts",
      ],
      text: 'import { sibling } from "./sibling.ts";\n',
      sites: [{ site: "literal", text: "./sibling.ts", start: 25, end: 37, line: 1 }],
      rewritten: 'import { sibling } from "./sibling.ts";\n',
    },
    {
      name: "two imports of a file Hone moved elsewhere",
      move: [
        "acme/mechanisms/eslint/ACME-1/helpers/names.ts",
        "acme/engines/eslint/direct-console/console-calls/helpers/names.ts",
      ],
      text: "import type { Names } from './helpers/names.ts';\nexport { names } from './helpers/names';\n",
      sites: [
        { site: "literal", text: "./helpers/names.ts", start: 28, end: 46, line: 1 },
        { site: "literal", text: "./helpers/names", start: 72, end: 87, line: 2 },
      ],
      rewritten:
        "import type { Names } from '../console-calls/helpers/names.ts';\nexport { names } from '../console-calls/helpers/names';\n",
    },
    {
      name: "the folder's index named by the folder itself",
      move: [
        "acme/mechanisms/eslint/ACME-1/index.ts",
        "acme/engines/eslint/direct-console/console-calls/index.ts",
      ],
      text: 'import { pieces } from ".";\nimport { more } from "./";\n',
      sites: [
        { site: "literal", text: ".", start: 24, end: 25, line: 1 },
        { site: "literal", text: "./", start: 50, end: 52, line: 2 },
      ],
      rewritten:
        'import { pieces } from "../console-calls";\nimport { more } from "../console-calls";\n',
    },
    {
      name: "an import of a file outside the folder, recomputed from where the file moves",
      move: [
        "acme/mechanisms/eslint/ACME-1/helpers/names.ts",
        "acme/engines/eslint/direct-console/console-calls/helpers/names.ts",
      ],
      text: 'import { shared } from "../../../shared/shared.ts";\nimport { up } from "..";\n',
      sites: [
        { site: "literal", text: "../../../shared/shared.ts", start: 24, end: 49, line: 1 },
        { site: "literal", text: "..", start: 72, end: 74, line: 2 },
      ],
      rewritten:
        'import { shared } from "../../../../shared/shared.ts";\nimport { up } from "../../../../mechanisms/eslint";\n',
    },
    {
      name: "a package import",
      move: [
        "acme/mechanisms/eslint/ACME-1/helpers/names.ts",
        "acme/engines/eslint/direct-console/console-calls/helpers/names.ts",
      ],
      text: 'import { z } from "zod";\n',
      sites: [{ site: "literal", text: "zod", start: 19, end: 22, line: 1 }],
      rewritten: 'import { z } from "zod";\n',
    },
  ] as const)(
    "rewrites each relative specifier for where its file moves: $name",
    ({ text, sites, rewritten, move: [original, destination] }) => {
      const folder = createRepoPath(FOLDER);
      assert(folder.outcome === "ok");
      const draft = createRepoPath(DRAFT);
      assert(draft.outcome === "ok");
      const draftMovedTo = createRepoPath(DRAFT_MOVED_TO);
      assert(draftMovedTo.outcome === "ok");
      const from = createRepoPath(original);
      assert(from.outcome === "ok");
      const to = createRepoPath(destination);
      assert(to.outcome === "ok");
      const otherFrom = createRepoPath("acme/mechanisms/eslint/ACME-1/forms/other.ts");
      assert(otherFrom.outcome === "ok");
      const otherTo = createRepoPath(
        "acme/engines/eslint/direct-console/console-calls/forms/other.ts",
      );
      assert(otherTo.outcome === "ok");
      const lastFrom = createRepoPath("acme/mechanisms/eslint/ACME-1/helpers/last.ts");
      assert(lastFrom.outcome === "ok");
      const lastTo = createRepoPath(
        "acme/engines/eslint/direct-console/draft-calls/helpers/last.ts",
      );
      assert(lastTo.outcome === "ok");
      const moved = new Map([
        [draft.value, draftMovedTo.value],
        [otherFrom.value, otherTo.value],
        [from.value, to.value],
        [lastFrom.value, lastTo.value],
      ]);
      const importsRewrittenOf = createMovedImportsRewrite({
        path: PATH,
        readSites: () => ({ outcome: "ok", value: sites }),
      });

      const outcome = importsRewrittenOf({
        text,
        file: draft.value,
        movedTo: draftMovedTo.value,
        folder: folder.value,
        moved,
      });

      expect(outcome).toStrictEqual({ outcome: "ok", value: rewritten });
    },
  );

  it("refuses a file whose import specifiers cannot be read, carrying the failure", () => {
    const folder = createRepoPath(FOLDER);
    assert(folder.outcome === "ok");
    const draft = createRepoPath(DRAFT);
    assert(draft.outcome === "ok");
    const draftMovedTo = createRepoPath(DRAFT_MOVED_TO);
    assert(draftMovedTo.outcome === "ok");
    const importsRewrittenOf = createMovedImportsRewrite({
      path: PATH,
      readSites: () => ({
        outcome: "failed",
        error: {
          kind: "engine-invalid",
          engine: "walker",
          fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no readSites" },
        },
      }),
    });

    const outcome = importsRewrittenOf({
      text: 'import "./names.ts";\n',
      file: draft.value,
      movedTo: draftMovedTo.value,
      folder: folder.value,
      moved: new Map([[draft.value, draftMovedTo.value]]),
    });

    expect(outcome).toStrictEqual({
      outcome: "failed",
      error: {
        reason: "sites-unread",
        failure: {
          kind: "engine-invalid",
          engine: "walker",
          fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "no readSites" },
        },
      },
    });
  });

  it("refuses a specifier that is not literal, naming its line", () => {
    const folder = createRepoPath(FOLDER);
    assert(folder.outcome === "ok");
    const draft = createRepoPath(DRAFT);
    assert(draft.outcome === "ok");
    const draftMovedTo = createRepoPath(DRAFT_MOVED_TO);
    assert(draftMovedTo.outcome === "ok");
    const importsRewrittenOf = createMovedImportsRewrite({
      path: PATH,
      readSites: () => ({ outcome: "ok", value: [{ site: "computed", text: "name", line: 2 }] }),
    });

    const outcome = importsRewrittenOf({
      text: "\nconst names = require(name);\n",
      file: draft.value,
      movedTo: draftMovedTo.value,
      folder: folder.value,
      moved: new Map([[draft.value, draftMovedTo.value]]),
    });

    expect(outcome).toStrictEqual({
      outcome: "failed",
      error: { reason: "specifier-not-literal", line: 2 },
    });
  });

  it("refuses an import of a file of the folder that is not there, naming its line", () => {
    const folder = createRepoPath(FOLDER);
    assert(folder.outcome === "ok");
    const draft = createRepoPath(DRAFT);
    assert(draft.outcome === "ok");
    const draftMovedTo = createRepoPath(DRAFT_MOVED_TO);
    assert(draftMovedTo.outcome === "ok");
    const importsRewrittenOf = createMovedImportsRewrite({
      path: PATH,
      readSites: () => ({
        outcome: "ok",
        value: [
          { site: "literal", text: "./zod.ts", start: 8, end: 16, line: 1 },
          { site: "literal", text: "./gone.ts", start: 27, end: 36, line: 2 },
        ],
      }),
    });

    const outcome = importsRewrittenOf({
      text: 'import "./zod.ts";\nimport "./gone.ts";\n',
      file: draft.value,
      movedTo: draftMovedTo.value,
      folder: folder.value,
      moved: new Map([[draft.value, draftMovedTo.value]]),
    });

    expect(outcome).toStrictEqual({
      outcome: "failed",
      error: { reason: "target-not-moved", line: 1 },
    });
  });

  it("leaves a file with no import specifiers as it is", () => {
    const folder = createRepoPath(FOLDER);
    assert(folder.outcome === "ok");
    const dataFile = createRepoPath("acme/mechanisms/eslint/ACME-1/data.json");
    assert(dataFile.outcome === "ok");
    const dataFileMovedTo = createRepoPath(
      "acme/engines/eslint/direct-console/console-calls/data.json",
    );
    assert(dataFileMovedTo.outcome === "ok");
    const importsRewrittenOf = createMovedImportsRewrite({
      path: PATH,
      readSites: () => ({ outcome: "ok", value: [] }),
    });

    const outcome = importsRewrittenOf({
      text: '{ "import": "./gone.ts" }\n',
      file: dataFile.value,
      movedTo: dataFileMovedTo.value,
      folder: folder.value,
      moved: new Map(),
    });

    expect(outcome).toStrictEqual({ outcome: "ok", value: '{ "import": "./gone.ts" }\n' });
  });
});
