import { describe, expect, it } from "vitest";

import type { DocSection } from "../../../src/domain/report/doc-section.ts";
import type { LockedPackage } from "../published-manifest/pnpm-lock.ts";
import {
  bundledPackageCodeOf,
  listDeadLinks,
  listUnresolvedDocSections,
  misplacedEntriesOf,
  undeclaredImportsOf,
  mapPinsToLockProblems,
  versionMentionsOf,
} from "./package-guards.ts";

describe("undeclaredImportsOf", () => {
  it("accepts imports of node: builtins, of each declared peer and dependency and of each one's subpaths", () => {
    const undeclaredImports = undeclaredImportsOf({
      outputs: [
        {
          path: "chunks/chunk-A.js",
          text: "",
          entryPoint: undefined,
          inputs: [],
          externalImports: [
            "node:fs",
            "eslint",
            "eslint/use-at-your-own-risk",
            "typescript",
            "zod",
            "zod/v4",
            "@eslint/plugin-kit",
          ],
        },
      ],
      declared: ["eslint", "typescript", "zod", "@eslint/plugin-kit"],
    });

    expect(undeclaredImports).toEqual([]);
  });

  it("names each output that imports a package declared neither as a peer nor as a dependency, and a bare builtin", () => {
    const undeclaredImports = undeclaredImportsOf({
      outputs: [
        {
          path: "chunks/chunk-A.js",
          text: "",
          entryPoint: undefined,
          inputs: [],
          externalImports: ["levn", "eslint", "zod"],
        },
        {
          path: "src/hone.js",
          text: "",
          entryPoint: undefined,
          inputs: [],
          externalImports: ["fs", "zod-extra", "eslint-plugin-x"],
        },
      ],
      declared: ["eslint", "zod"],
    });

    expect(undeclaredImports).toEqual([
      "chunks/chunk-A.js imports levn",
      "src/hone.js imports fs",
      "src/hone.js imports zod-extra",
      "src/hone.js imports eslint-plugin-x",
    ]);
  });
});

describe("misplacedEntriesOf", () => {
  it("accepts entries emitted at their own path holding their own code", () => {
    const misplacedEntries = misplacedEntriesOf({
      entryPoints: ["mechanisms/eslint/runner/runner.ts"],
      outputs: [
        {
          path: "mechanisms/eslint/runner/runner.js",
          text: "",
          entryPoint: "mechanisms/eslint/runner/runner.ts",
          inputs: ["mechanisms/eslint/runner/runner.ts"],
          externalImports: [],
        },
      ],
    });

    expect(misplacedEntries).toEqual([]);
  });

  it("names an entry whose code another entry pulled into a shared chunk, and an entry with no output at its path", () => {
    const misplacedEntries = misplacedEntriesOf({
      entryPoints: ["mechanisms/eslint/runner/runner.ts", "src/hone.ts"],
      outputs: [
        {
          path: "mechanisms/eslint/runner/runner.js",
          text: "",
          entryPoint: "mechanisms/eslint/runner/runner.ts",
          inputs: [],
          externalImports: [],
        },
        {
          path: "chunks/chunk-A.js",
          text: "",
          entryPoint: undefined,
          inputs: ["mechanisms/eslint/runner/runner.ts"],
          externalImports: [],
        },
      ],
    });

    expect(misplacedEntries).toEqual([
      "mechanisms/eslint/runner/runner.ts is not emitted with its own code at mechanisms/eslint/runner/runner.js",
      "src/hone.ts is not emitted with its own code at src/hone.js",
    ]);
  });
});

const LOCKED: readonly LockedPackage[] = [
  { name: "zod", version: "4.4.3" },
  { name: "@eslint/plugin-kit", version: "0.7.3" },
];

describe("mapPinsToLockProblems", () => {
  it("accepts dependencies pinned to the version the lock holds", () => {
    const pins = { zod: "4.4.3", "@eslint/plugin-kit": "0.7.3" };

    const problems = mapPinsToLockProblems({ pins, locked: LOCKED });

    expect(problems).toEqual([]);
  });

  it("names a dependency pinned below or above the version the lock holds", () => {
    const pins = { zod: "4.4.2", "@eslint/plugin-kit": "0.7.4" };

    const problems = mapPinsToLockProblems({ pins, locked: LOCKED });

    expect(problems).toEqual([
      "zod is pinned to 4.4.2, not the locked 4.4.3",
      "@eslint/plugin-kit is pinned to 0.7.4, not the locked 0.7.3",
    ]);
  });

  it("names a dependency given as a range rather than the locked version", () => {
    const pins = { zod: "^4.4.3", "@eslint/plugin-kit": ">=0.7.3" };

    const problems = mapPinsToLockProblems({ pins, locked: LOCKED });

    expect(problems).toEqual([
      "zod is pinned to ^4.4.3, not the locked 4.4.3",
      "@eslint/plugin-kit is pinned to >=0.7.3, not the locked 0.7.3",
    ]);
  });

  it("names a dependency the lock's root importer holds no version of", () => {
    const pins = { levn: "0.4.1" };

    const problems = mapPinsToLockProblems({ pins, locked: LOCKED });

    expect(problems).toEqual([
      "levn is pinned to 0.4.1, but the lock's root importer holds no version of it",
    ]);
  });
});

describe("bundledPackageCodeOf", () => {
  it("accepts a bundle that carries no installed package's code", () => {
    const bundledPackageCode = bundledPackageCodeOf({ packageRoots: [] });

    expect(bundledPackageCode).toEqual([]);
  });

  it("names each installed package whose code the bundle carries", () => {
    const bundledPackageCode = bundledPackageCodeOf({
      packageRoots: ["node_modules/zod", "../../node_modules/levn"],
    });

    expect(bundledPackageCode).toEqual([
      "node_modules/zod is bundled into the package",
      "../../node_modules/levn is bundled into the package",
    ]);
  });
});

describe("listDeadLinks", () => {
  it("accepts links to shipped files and folders, anchors, and absolute URLs", () => {
    const deadLinks = listDeadLinks({
      pages: [
        {
          path: "README.md",
          text: "[a](ADOPTING.md#2-install) [b](methods/) [c](https://example.com) [d](#runtime)",
        },
        { path: "ADOPTING.md", text: "[back](README.md)" },
        { path: "methods/README.md", text: "" },
        { path: "rules/CD-1/README.md", text: "[up](../../ADOPTING.md#9-apply)" },
      ],
      paths: ["README.md", "ADOPTING.md", "methods/README.md", "rules/CD-1/README.md"],
    });

    expect(deadLinks).toEqual([]);
  });

  it("names each page link to a file the package does not ship", () => {
    const deadLinks = listDeadLinks({
      pages: [
        { path: "README.md", text: "[a](tests/test-fixtures/walkthrough/) [b](MIGRATING.md)" },
        { path: "rules/CD-1/README.md", text: "[piece](../../mechanisms/eslint/CD-1/README.md)" },
        { path: "src/hone.js", text: "[not](a-link.md)" },
      ],
      paths: ["README.md", "rules/CD-1/README.md", "src/hone.js"],
    });

    expect(deadLinks).toEqual([
      "README.md links to tests/test-fixtures/walkthrough",
      "README.md links to MIGRATING.md",
      "rules/CD-1/README.md links to mechanisms/eslint/CD-1/README.md",
    ]);
  });

  it("reads no link inside a code span or a fenced code block, but still names one in the prose beside them", () => {
    const page =
      'Spelt through a computed key, `rows["map"](f)`, or ``calls[0](a)``.\n\n```ts\nconst mapped = rows["map"](f);\n```\n\n~~~\n[guide](missing-guide.md)\n~~~\n\nSee [the walkthrough](walkthrough.md).\n';

    const dead = listDeadLinks({
      pages: [{ path: "rules/README.md", text: page }],
      paths: ["rules/README.md"],
    });

    expect(dead).toEqual(["rules/README.md links to rules/walkthrough.md"]);
  });

  it.each([
    {
      name: "a code block closed by a longer fence",
      text: "```\n[inside](inside.md)\n````\n\nSee [after](after.md).\n",
    },
    {
      name: "a run of backticks whose last one alone could open a span",
      text: "A run ```[after](after.md)` of ticks that closes nothing.\n",
    },
    {
      name: "a backtick whose closing one sits past a blank line",
      text: "An unclosed `tick.\n\nSee [after](after.md) and `[inside](inside.md)`.\n",
    },
    {
      name: "a line that opens with a code span holding three backticks",
      text: "```code``` then [after](after.md)\n",
    },
    {
      name: "a tilde fence whose info string holds backticks",
      text: "~~~ `js`\n[inside](inside.md)\n~~~\n\nSee [after](after.md).\n",
    },
  ])("reads $name as markdown reads it", ({ text }) => {
    const pages = [{ path: "README.md", text }];

    const dead = listDeadLinks({ pages, paths: ["README.md"] });

    expect(dead).toEqual(["README.md links to after.md"]);
  });

  it("reads a fence that is never closed as code to the end of the page", () => {
    const pages = [
      { path: "README.md", text: "See [before](before.md).\n\n```\n[inside](inside.md)\n" },
    ];

    const dead = listDeadLinks({ pages, paths: ["README.md"] });

    expect(dead).toEqual(["README.md links to before.md"]);
  });

  it("accepts a link to a listed file whose text it was not given", () => {
    const pages = [{ path: "README.md", text: "[entry](src/hone.ts) [folder](rules/)" }];
    const paths = ["README.md", "src/hone.ts", "rules/rules/guard-first.md"];

    const dead = listDeadLinks({ pages, paths });

    expect(dead).toEqual([]);
  });
});

describe("versionMentionsOf", () => {
  it("accepts pages naming a placeholder tarball, older versions in prose, toolchain versions and other packages' tarballs", () => {
    const versionMentions = versionMentionsOf({
      files: [
        {
          path: "README.md",
          text: "Download `hailstails-hone-<version>.tgz`; TypeScript 4.8.4 or later.",
        },
        {
          path: "MIGRATING.md",
          text: "Version `0.1.0-pre.1` shipped as `honed-0.1.0-pre.1.tgz`.",
        },
        {
          path: "ADOPTING.md",
          text: "Not `other-core-0.1.0-pre.3.tgz`, and not 0.1.0-pre.30 or 10.1.0-pre.3.",
        },
        { path: "rules/CD-1/discipline.json", text: "hailstails-hone-0.0.0.tgz 0.1.0-pre.3" },
      ],
      tarballStem: "hailstails-hone",
      version: "0.1.0-pre.3",
    });

    expect(versionMentions).toEqual([]);
  });

  it("names each versioned tarball of the package a shipped page names, at any version", () => {
    const versionMentions = versionMentionsOf({
      files: [
        { path: "README.md", text: "wrote artefacts/hailstails-hone-0.0.0.tgz" },
        { path: "ADOPTING.md", text: "vendor/hailstails-hone/hailstails-hone-0.1.0-pre.3.tgz" },
      ],
      tarballStem: "hailstails-hone",
      version: "0.1.0-pre.3",
    });

    expect(versionMentions).toEqual([
      "README.md names hailstails-hone-0.0.0.tgz",
      "ADOPTING.md names hailstails-hone-0.1.0-pre.3.tgz",
    ]);
  });

  it("names each shipped page that names the package's current version, with or without a v", () => {
    const versionMentions = versionMentionsOf({
      files: [
        { path: "README.md", text: "The current version, `0.1.0`, is stable; so is 0.1.0." },
        {
          path: "ADOPTING.md",
          text: "See the [`v0.1.0` release](https://github.com/example/tool/releases/tag/v0.1.0).",
        },
        { path: "docs/notes.md", text: "Not 0.1.0-pre.3, 0.1.0.1 or 10.1.0." },
      ],
      tarballStem: "hailstails-hone",
      version: "0.1.0",
    });

    expect(versionMentions).toEqual([
      "README.md names 0.1.0",
      "README.md names 0.1.0",
      "ADOPTING.md names v0.1.0",
      "ADOPTING.md names v0.1.0",
    ]);
  });
});

describe("listUnresolvedDocSections", () => {
  it("resolves a section by its heading's words, numbered or not, at any level", () => {
    const pages = [
      { path: "ADOPTING.md", text: "# Adopting\n\n### 2a. On the new compiler\n\nText." },
      { path: "MIGRATING.md", text: "## Moving off the old key ##\n" },
    ];
    const sections: Readonly<Record<string, DocSection>> = {
      compiler: { page: "ADOPTING.md", heading: "On the new compiler" },
      oldKey: { page: "MIGRATING.md", heading: "Moving off the old key" },
    };

    const unresolved = listUnresolvedDocSections({ pages, sections });

    expect(unresolved).toEqual([]);
  });

  it("names each section whose page holds no such heading, or is not among the pages", () => {
    const pages = [
      {
        path: "ADOPTING.md",
        text: "# Adopting\n\nOn the new compiler\n\n```md\n## Kept in a fence\n```\n",
      },
    ];
    const sections: Readonly<Record<string, DocSection>> = {
      paragraph: { page: "ADOPTING.md", heading: "On the new compiler" },
      fenced: { page: "ADOPTING.md", heading: "Kept in a fence" },
      unshipped: { page: "MIGRATING.md", heading: "Moving off the old key" },
    };

    const unresolved = listUnresolvedDocSections({ pages, sections });

    expect(unresolved).toEqual([
      expect.stringContaining("On the new compiler"),
      expect.stringContaining("Kept in a fence"),
      expect.stringContaining("MIGRATING.md"),
    ]);
  });
});
