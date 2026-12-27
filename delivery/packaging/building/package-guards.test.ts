import { describe, expect, it } from "vitest";

import type { LockedPackage } from "../published-manifest/pnpm-lock.ts";
import {
  listDeadLinks,
  listUnshippedTargets,
  listMisplacedEntries,
  listUndeclaredImports,
  mapPinsToLockProblems,
  listVersionMentions,
} from "./package-guards.ts";

describe("listUndeclaredImports", () => {
  it("accepts imports of node: builtins, of each declared peer and dependency and of each one's subpaths", () => {
    const undeclaredImports = listUndeclaredImports({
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
    const undeclaredImports = listUndeclaredImports({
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
      { output: "chunks/chunk-A.js", specifier: "levn" },
      { output: "src/hone.js", specifier: "fs" },
      { output: "src/hone.js", specifier: "zod-extra" },
      { output: "src/hone.js", specifier: "eslint-plugin-x" },
    ]);
  });
});

describe("listMisplacedEntries", () => {
  it("accepts entries emitted at their own path holding their own code", () => {
    const misplacedEntries = listMisplacedEntries({
      entryPoints: ["src/infrastructure/engines/eslint/runner/runner.ts"],
      outputs: [
        {
          path: "src/infrastructure/engines/eslint/runner/runner.js",
          text: "",
          entryPoint: "src/infrastructure/engines/eslint/runner/runner.ts",
          inputs: ["src/infrastructure/engines/eslint/runner/runner.ts"],
          externalImports: [],
        },
      ],
    });

    expect(misplacedEntries).toEqual([]);
  });

  it("names an entry whose code another entry pulled into a shared chunk, and an entry with no output at its path", () => {
    const misplacedEntries = listMisplacedEntries({
      entryPoints: ["src/infrastructure/engines/eslint/runner/runner.ts", "src/hone.ts"],
      outputs: [
        {
          path: "src/infrastructure/engines/eslint/runner/runner.js",
          text: "",
          entryPoint: "src/infrastructure/engines/eslint/runner/runner.ts",
          inputs: [],
          externalImports: [],
        },
        {
          path: "chunks/chunk-A.js",
          text: "",
          entryPoint: undefined,
          inputs: ["src/infrastructure/engines/eslint/runner/runner.ts"],
          externalImports: [],
        },
      ],
    });

    expect(misplacedEntries).toEqual([
      {
        entryPoint: "src/infrastructure/engines/eslint/runner/runner.ts",
        built: "src/infrastructure/engines/eslint/runner/runner.js",
      },
      { entryPoint: "src/hone.ts", built: "src/hone.js" },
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
      { kind: "pin-not-locked", name: "zod", pin: "4.4.2", locked: "4.4.3" },
      { kind: "pin-not-locked", name: "@eslint/plugin-kit", pin: "0.7.4", locked: "0.7.3" },
    ]);
  });

  it("names a dependency given as a range rather than the locked version", () => {
    const pins = { zod: "^4.4.3", "@eslint/plugin-kit": ">=0.7.3" };

    const problems = mapPinsToLockProblems({ pins, locked: LOCKED });

    expect(problems).toEqual([
      { kind: "pin-not-locked", name: "zod", pin: "^4.4.3", locked: "4.4.3" },
      { kind: "pin-not-locked", name: "@eslint/plugin-kit", pin: ">=0.7.3", locked: "0.7.3" },
    ]);
  });

  it("names a dependency the lock's root importer holds no version of", () => {
    const pins = { levn: "0.4.1" };

    const problems = mapPinsToLockProblems({ pins, locked: LOCKED });

    expect(problems).toEqual([{ kind: "pin-unheld", name: "levn", pin: "0.4.1" }]);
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
        { path: "rules/claimed-type/README.md", text: "[up](../../ADOPTING.md#9-apply)" },
      ],
      paths: ["README.md", "ADOPTING.md", "methods/README.md", "rules/claimed-type/README.md"],
    });

    expect(deadLinks).toEqual([]);
  });

  it("names each page link to a file the package does not ship", () => {
    const deadLinks = listDeadLinks({
      pages: [
        { path: "README.md", text: "[a](tests/test-fixtures/walkthrough/) [b](MIGRATING.md)" },
        {
          path: "rules/claimed-type/README.md",
          text: "[piece](../../infrastructure/engines/eslint/claimed-type/explicit-any/README.md)",
        },
        { path: "src/hone.js", text: "[not](a-link.md)" },
      ],
      paths: ["README.md", "rules/claimed-type/README.md", "src/hone.js"],
    });

    expect(deadLinks).toEqual([
      { page: "README.md", target: "tests/test-fixtures/walkthrough" },
      { page: "README.md", target: "MIGRATING.md" },
      {
        page: "rules/claimed-type/README.md",
        target: "infrastructure/engines/eslint/claimed-type/explicit-any/README.md",
      },
    ]);
  });

  it("reads no link inside a code span or a fenced code block, but still names one in the prose beside them", () => {
    const page =
      'Spelt through a computed key, `rows["map"](f)`, or ``calls[0](a)``.\n\n```ts\nconst mapped = rows["map"](f);\n```\n\n~~~\n[guide](missing-guide.md)\n~~~\n\nSee [the walkthrough](walkthrough.md).\n';

    const dead = listDeadLinks({
      pages: [{ path: "rules/README.md", text: page }],
      paths: ["rules/README.md"],
    });

    expect(dead).toEqual([{ page: "rules/README.md", target: "rules/walkthrough.md" }]);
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

    expect(dead).toEqual([{ page: "README.md", target: "after.md" }]);
  });

  it("reads a fence that is never closed as code to the end of the page", () => {
    const pages = [
      { path: "README.md", text: "See [before](before.md).\n\n```\n[inside](inside.md)\n" },
    ];

    const dead = listDeadLinks({ pages, paths: ["README.md"] });

    expect(dead).toEqual([{ page: "README.md", target: "before.md" }]);
  });

  it("accepts a link to a listed file whose text it was not given", () => {
    const pages = [{ path: "README.md", text: "[entry](src/hone.ts) [folder](rules/)" }];
    const paths = ["README.md", "src/hone.ts", "rules/rules/guard-first.md"];

    const dead = listDeadLinks({ pages, paths });

    expect(dead).toEqual([]);
  });
});

describe("listVersionMentions", () => {
  it("accepts pages naming a placeholder tarball, older versions in prose, toolchain versions and other packages' tarballs", () => {
    const versionMentions = listVersionMentions({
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
        { path: "rules/claimed-type/symptom.json", text: "hailstails-hone-0.0.0.tgz 0.1.0-pre.3" },
      ],
      tarballStem: "hailstails-hone",
      version: "0.1.0-pre.3",
    });

    expect(versionMentions).toEqual([]);
  });

  it("names each versioned tarball of the package a shipped page names, at any version", () => {
    const versionMentions = listVersionMentions({
      files: [
        { path: "README.md", text: "wrote artefacts/hailstails-hone-0.0.0.tgz" },
        { path: "ADOPTING.md", text: "vendor/hailstails-hone/hailstails-hone-0.1.0-pre.3.tgz" },
      ],
      tarballStem: "hailstails-hone",
      version: "0.1.0-pre.3",
    });

    expect(versionMentions).toEqual([
      { file: "README.md", mention: "hailstails-hone-0.0.0.tgz" },
      { file: "ADOPTING.md", mention: "hailstails-hone-0.1.0-pre.3.tgz" },
    ]);
  });

  it("names each shipped page that names the package's current version, with or without a v", () => {
    const versionMentions = listVersionMentions({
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
      { file: "README.md", mention: "0.1.0" },
      { file: "README.md", mention: "0.1.0" },
      { file: "ADOPTING.md", mention: "v0.1.0" },
      { file: "ADOPTING.md", mention: "v0.1.0" },
    ]);
  });
});

describe("listUnshippedTargets", () => {
  it("names each target that is neither a shipped file nor a shipped folder", () => {
    const targets = { page: "docs/a.md", folder: "methods", missing: "docs/b.md" };
    const paths = ["docs/a.md", "methods/README.md"];

    const unshipped = listUnshippedTargets({ targets, paths });

    expect(unshipped).toEqual(["docs/b.md"]);
  });
});
