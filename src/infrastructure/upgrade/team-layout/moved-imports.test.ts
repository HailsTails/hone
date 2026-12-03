import { describe, expect, it } from "vitest";

import type { ImportSpecifierSite } from "../../../application/ports/syntax/import-specifier-sites.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createImportsRewrittenOf } from "./moved-imports.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

const FOLDER = repoPathOf("acme/mechanisms/eslint/ACME-1");

const DRAFT = repoPathOf("acme/mechanisms/eslint/ACME-1/draft.ts");

const DRAFT_MOVED_TO = repoPathOf("acme/engines/eslint/direct-console/draft-calls/draft.ts");

const MOVED = new Map([
  [DRAFT, DRAFT_MOVED_TO],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/helpers/names.ts"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/helpers/names.ts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/index.ts"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/index.ts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/sibling.ts"),
    repoPathOf("acme/engines/eslint/direct-console/draft-calls/sibling.ts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/view.tsx"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/view.tsx"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/types.d.ts"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/types.d.ts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/legacy.js"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/legacy.js"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/widget.jsx"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/widget.jsx"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/source.ts"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/source.ts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/module.mts"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/module.mts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/common.cts"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/common.cts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/tsx-index/index.tsx"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/tsx-index/index.tsx"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/dts-index/index.d.ts"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/dts-index/index.d.ts"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/js-index/index.js"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/js-index/index.js"),
  ],
  [
    repoPathOf("acme/mechanisms/eslint/ACME-1/forms/jsx-index/index.jsx"),
    repoPathOf("acme/engines/eslint/direct-console/console-calls/forms/jsx-index/index.jsx"),
  ],
]);

describe("createImportsRewrittenOf", () => {
  it.each<{
    readonly name: string;
    readonly text: string;
    readonly sites: readonly ImportSpecifierSite[];
    readonly rewritten: string;
  }>([
    {
      name: "a .tsx file named without its extension",
      text: 'import "./forms/view";\n',
      sites: [{ site: "literal", text: "./forms/view", start: 8, end: 20, line: 1 }],
      rewritten: 'import "../console-calls/forms/view";\n',
    },
    {
      name: "a .d.ts file named without its extension",
      text: 'import type { Shape } from "./forms/types";\n',
      sites: [{ site: "literal", text: "./forms/types", start: 28, end: 41, line: 1 }],
      rewritten: 'import type { Shape } from "../console-calls/forms/types";\n',
    },
    {
      name: "a .js file named without its extension",
      text: 'import "./forms/legacy";\n',
      sites: [{ site: "literal", text: "./forms/legacy", start: 8, end: 22, line: 1 }],
      rewritten: 'import "../console-calls/forms/legacy";\n',
    },
    {
      name: "a .jsx file named without its extension",
      text: 'import "./forms/widget";\n',
      sites: [{ site: "literal", text: "./forms/widget", start: 8, end: 22, line: 1 }],
      rewritten: 'import "../console-calls/forms/widget";\n',
    },
    {
      name: "a folder's index.tsx",
      text: 'import "./forms/tsx-index";\n',
      sites: [{ site: "literal", text: "./forms/tsx-index", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/tsx-index";\n',
    },
    {
      name: "a folder's index.d.ts",
      text: 'import "./forms/dts-index";\n',
      sites: [{ site: "literal", text: "./forms/dts-index", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/dts-index";\n',
    },
    {
      name: "a folder's index.js",
      text: 'import "./forms/js-index";\n',
      sites: [{ site: "literal", text: "./forms/js-index", start: 8, end: 24, line: 1 }],
      rewritten: 'import "../console-calls/forms/js-index";\n',
    },
    {
      name: "a folder's index.jsx",
      text: 'import "./forms/jsx-index";\n',
      sites: [{ site: "literal", text: "./forms/jsx-index", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/jsx-index";\n',
    },
    {
      name: "a .ts file named by the .js it emits",
      text: 'import "./forms/source.js";\n',
      sites: [{ site: "literal", text: "./forms/source.js", start: 8, end: 25, line: 1 }],
      rewritten: 'import "../console-calls/forms/source.js";\n',
    },
    {
      name: "a .tsx file named by the .js it emits",
      text: 'import "./forms/view.js";\n',
      sites: [{ site: "literal", text: "./forms/view.js", start: 8, end: 23, line: 1 }],
      rewritten: 'import "../console-calls/forms/view.js";\n',
    },
    {
      name: "a .mts file named by the .mjs it emits",
      text: 'import "./forms/module.mjs";\n',
      sites: [{ site: "literal", text: "./forms/module.mjs", start: 8, end: 26, line: 1 }],
      rewritten: 'import "../console-calls/forms/module.mjs";\n',
    },
    {
      name: "a .cts file named by the .cjs it emits",
      text: 'import "./forms/common.cjs";\n',
      sites: [{ site: "literal", text: "./forms/common.cjs", start: 8, end: 26, line: 1 }],
      rewritten: 'import "../console-calls/forms/common.cjs";\n',
    },
    {
      name: "a .tsx file named by the .jsx it emits",
      text: 'import "./forms/view.jsx";\n',
      sites: [{ site: "literal", text: "./forms/view.jsx", start: 8, end: 24, line: 1 }],
      rewritten: 'import "../console-calls/forms/view.jsx";\n',
    },
    {
      name: "a sibling that moves into the same check",
      text: 'import { sibling } from "./sibling.ts";\n',
      sites: [{ site: "literal", text: "./sibling.ts", start: 25, end: 37, line: 1 }],
      rewritten: 'import { sibling } from "./sibling.ts";\n',
    },
    {
      name: "two imports of a file Hone moved elsewhere",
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
      text: 'import { z } from "zod";\n',
      sites: [{ site: "literal", text: "zod", start: 19, end: 22, line: 1 }],
      rewritten: 'import { z } from "zod";\n',
    },
  ])(
    "rewrites each relative specifier for where its file moves: $name",
    ({ text, sites, rewritten }) => {
      const importsRewrittenOf = createImportsRewrittenOf({ path: PATH, readSites: () => sites });

      const outcome = importsRewrittenOf({
        text,
        file: DRAFT,
        movedTo: DRAFT_MOVED_TO,
        folder: FOLDER,
        moved: MOVED,
      });

      expect(outcome).toStrictEqual({ outcome: "ok", value: rewritten });
    },
  );

  it("refuses a specifier that is not literal, naming its line", () => {
    const importsRewrittenOf = createImportsRewrittenOf({
      path: PATH,
      readSites: () => [{ site: "computed", line: 2 }],
    });

    const outcome = importsRewrittenOf({
      text: "\nconst names = require(name);\n",
      file: DRAFT,
      movedTo: DRAFT_MOVED_TO,
      folder: FOLDER,
      moved: MOVED,
    });

    expect(outcome).toStrictEqual({
      outcome: "failed",
      error: { reason: "specifier-not-literal", line: 2 },
    });
  });

  it("refuses an import of a file of the folder that is not there, naming its line", () => {
    const importsRewrittenOf = createImportsRewrittenOf({
      path: PATH,
      readSites: () => [
        { site: "literal", text: "./zod.ts", start: 8, end: 16, line: 1 },
        { site: "literal", text: "./gone.ts", start: 27, end: 36, line: 2 },
      ],
    });

    const outcome = importsRewrittenOf({
      text: 'import "./zod.ts";\nimport "./gone.ts";\n',
      file: DRAFT,
      movedTo: DRAFT_MOVED_TO,
      folder: FOLDER,
      moved: MOVED,
    });

    expect(outcome).toStrictEqual({
      outcome: "failed",
      error: { reason: "target-not-moved", line: 1 },
    });
  });

  it("leaves a file with no import specifiers as it is", () => {
    const importsRewrittenOf = createImportsRewrittenOf({ path: PATH, readSites: () => [] });

    const outcome = importsRewrittenOf({
      text: '{ "import": "./gone.ts" }\n',
      file: repoPathOf("acme/mechanisms/eslint/ACME-1/data.json"),
      movedTo: repoPathOf("acme/engines/eslint/direct-console/console-calls/data.json"),
      folder: FOLDER,
      moved: MOVED,
    });

    expect(outcome).toStrictEqual({ outcome: "ok", value: '{ "import": "./gone.ts" }\n' });
  });
});
