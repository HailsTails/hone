import { describe, expect, it } from "vitest";

import type { LockedPackage } from "../published-manifest/pnpm-lock.ts";
import {
  bundledPackageCodeOf,
  checkBundle,
  checkLockedRanges,
  deadLinksOf,
  misplacedEntriesOf,
  undeclaredImportsOf,
  unlockedRangesOf,
  versionMentionsOf,
} from "./package-guards.ts";

describe("undeclaredImportsOf", () => {
  it("accepts imports of node: builtins, of each declared peer and dependency and of each one's subpaths", () => {
    expect(
      undeclaredImportsOf({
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
      }),
    ).toEqual([]);
  });

  it("names each output that imports a package declared neither as a peer nor as a dependency, and a bare builtin", () => {
    expect(
      undeclaredImportsOf({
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
      }),
    ).toEqual([
      "chunks/chunk-A.js imports levn",
      "src/hone.js imports fs",
      "src/hone.js imports zod-extra",
      "src/hone.js imports eslint-plugin-x",
    ]);
  });
});

describe("misplacedEntriesOf", () => {
  it("accepts entries emitted at their own path holding their own code", () => {
    expect(
      misplacedEntriesOf({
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
      }),
    ).toEqual([]);
  });

  it("names an entry whose code another entry pulled into a shared chunk, and an entry with no output at its path", () => {
    expect(
      misplacedEntriesOf({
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
      }),
    ).toEqual([
      "mechanisms/eslint/runner/runner.ts is not emitted with its own code at mechanisms/eslint/runner/runner.js",
      "src/hone.ts is not emitted with its own code at src/hone.js",
    ]);
  });
});

const LOCKED: readonly LockedPackage[] = [
  { name: "zod", version: "4.4.3" },
  { name: "@eslint/plugin-kit", version: "0.7.3" },
];

describe("unlockedRangesOf", () => {
  it("accepts dependencies published as caret ranges whose floor is the version the lock holds", () => {
    expect(
      unlockedRangesOf({
        ranges: { zod: "^4.4.3", "@eslint/plugin-kit": "^0.7.3" },
        locked: LOCKED,
      }),
    ).toEqual([]);
  });

  it("names a dependency whose caret range starts below or above the version the lock holds", () => {
    expect(
      unlockedRangesOf({
        ranges: { zod: "^4.4.2", "@eslint/plugin-kit": "^0.7.4" },
        locked: LOCKED,
      }),
    ).toEqual([
      "zod is published as ^4.4.2, whose floor is not the locked 4.4.3",
      "@eslint/plugin-kit is published as ^0.7.4, whose floor is not the locked 0.7.3",
    ]);
  });

  it("names a dependency published as an exact version or as anything wider than a caret range", () => {
    expect(
      unlockedRangesOf({
        ranges: { zod: "4.4.3", "@eslint/plugin-kit": ">=0.7.3" },
        locked: LOCKED,
      }),
    ).toEqual([
      "zod is published as 4.4.3, which is not a caret range of one release",
      "@eslint/plugin-kit is published as >=0.7.3, which is not a caret range of one release",
    ]);
  });

  it("names a dependency the lock's root importer holds no version of", () => {
    expect(unlockedRangesOf({ ranges: { levn: "^0.4.1" }, locked: LOCKED })).toEqual([
      "levn is published as ^0.4.1, but the lock's root importer holds no version of it",
    ]);
  });
});

describe("bundledPackageCodeOf", () => {
  it("accepts a bundle that carries no installed package's code", () => {
    expect(bundledPackageCodeOf({ packageRoots: [] })).toEqual([]);
  });

  it("names each installed package whose code the bundle carries", () => {
    expect(
      bundledPackageCodeOf({ packageRoots: ["node_modules/zod", "../../node_modules/levn"] }),
    ).toEqual([
      "node_modules/zod is bundled into the package",
      "../../node_modules/levn is bundled into the package",
    ]);
  });
});

describe("deadLinksOf", () => {
  it("accepts links to shipped files and folders, anchors, and absolute URLs", () => {
    expect(
      deadLinksOf({
        files: [
          {
            path: "README.md",
            text: "[a](ADOPTING.md#2-install) [b](methods/) [c](https://example.com) [d](#runtime)",
          },
          { path: "ADOPTING.md", text: "[back](README.md)" },
          { path: "methods/README.md", text: "" },
          { path: "rules/CD-1/README.md", text: "[up](../../ADOPTING.md#9-apply)" },
        ],
      }),
    ).toEqual([]);
  });

  it("names each page link to a file the package does not ship", () => {
    expect(
      deadLinksOf({
        files: [
          { path: "README.md", text: "[a](tests/test-fixtures/walkthrough/) [b](MIGRATING.md)" },
          { path: "rules/CD-1/README.md", text: "[piece](../../mechanisms/eslint/CD-1/README.md)" },
          { path: "src/hone.js", text: "[not](a-link.md)" },
        ],
      }),
    ).toEqual([
      "README.md links to tests/test-fixtures/walkthrough",
      "README.md links to MIGRATING.md",
      "rules/CD-1/README.md links to mechanisms/eslint/CD-1/README.md",
    ]);
  });

  it("reads no link inside a code span or a fenced code block, but still names one in the prose beside them", () => {
    const page =
      'Spelt through a computed key, `rows["map"](f)`, or ``calls[0](a)``.\n\n```ts\nconst mapped = rows["map"](f);\n```\n\n~~~\n[guide](missing-guide.md)\n~~~\n\nSee [the walkthrough](walkthrough.md).\n';

    const dead = deadLinksOf({ files: [{ path: "rules/README.md", text: page }] });

    expect(dead).toEqual(["rules/README.md links to rules/walkthrough.md"]);
  });
});

describe("versionMentionsOf", () => {
  it("accepts pages naming a placeholder tarball, older versions in prose, toolchain versions and other packages' tarballs", () => {
    expect(
      versionMentionsOf({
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
      }),
    ).toEqual([]);
  });

  it("names each versioned tarball of the package a shipped page names, at any version", () => {
    expect(
      versionMentionsOf({
        files: [
          { path: "README.md", text: "wrote artefacts/hailstails-hone-0.0.0.tgz" },
          { path: "ADOPTING.md", text: "vendor/hailstails-hone/hailstails-hone-0.1.0-pre.3.tgz" },
        ],
        tarballStem: "hailstails-hone",
        version: "0.1.0-pre.3",
      }),
    ).toEqual([
      "README.md names hailstails-hone-0.0.0.tgz",
      "ADOPTING.md names hailstails-hone-0.1.0-pre.3.tgz",
    ]);
  });

  it("names each shipped page that names the package's current version, with or without a v", () => {
    expect(
      versionMentionsOf({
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
      }),
    ).toEqual([
      "README.md names 0.1.0",
      "README.md names 0.1.0",
      "ADOPTING.md names v0.1.0",
      "ADOPTING.md names v0.1.0",
    ]);
  });
});

describe("checkBundle", () => {
  it("passes a bundle whose entries hold their own code and import only what is declared", () => {
    const checked = checkBundle({
      entryPoints: ["src/hone.ts"],
      declared: ["zod"],
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "await run();\n",
            entryPoint: "src/hone.ts",
            inputs: ["src/hone.ts"],
            externalImports: ["zod", "node:fs"],
          },
        ],
        packageRoots: [],
      },
    });

    expect(checked).toEqual({
      outcome: "ok",
      value: {
        outputs: [
          {
            path: "src/hone.js",
            text: "await run();\n",
            entryPoint: "src/hone.ts",
            inputs: ["src/hone.ts"],
            externalImports: ["zod", "node:fs"],
          },
        ],
        packageRoots: [],
      },
    });
  });

  it("fails naming an output that imports a package nobody declared", () => {
    const checked = checkBundle({
      entryPoints: ["src/hone.ts"],
      declared: [],
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "await run();\n",
            entryPoint: "src/hone.ts",
            inputs: ["src/hone.ts"],
            externalImports: ["levn"],
          },
        ],
        packageRoots: [],
      },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error:
        "FAIL: bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency: src/hone.js imports levn",
    });
  });

  it("fails naming an installed package whose code the bundle carries", () => {
    const checked = checkBundle({
      entryPoints: ["src/hone.ts"],
      declared: [],
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "await run();\n",
            entryPoint: "src/hone.ts",
            inputs: ["src/hone.ts"],
            externalImports: [],
          },
        ],
        packageRoots: ["node_modules/zod"],
      },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error:
        "FAIL: bundle: an output carries an installed package's code, which the package imports by name instead: node_modules/zod is bundled into the package",
    });
  });

  it("fails naming an entry whose code was moved into a shared chunk", () => {
    const checked = checkBundle({
      entryPoints: ["src/hone.ts"],
      declared: [],
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "export {};\n",
            entryPoint: "src/hone.ts",
            inputs: [],
            externalImports: [],
          },
        ],
        packageRoots: [],
      },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error:
        "FAIL: bundle: an entry would not find the install root from its own module: src/hone.ts is not emitted with its own code at src/hone.js",
    });
  });
});

describe("checkLockedRanges", () => {
  it("passes ranges that start at the versions the lock holds", () => {
    const checked = checkLockedRanges({
      lock: {
        path: "/package/pnpm-lock.yaml",
        text: "lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.4.3\n        version: 4.4.3\nsnapshots:\n  zod@4.4.3: {}\n",
      },
      ranges: { zod: "^4.4.3" },
    });

    expect(checked).toEqual({ outcome: "ok", value: { zod: "^4.4.3" } });
  });

  it("fails naming the lock it cannot read", () => {
    const checked = checkLockedRanges({
      lock: { path: "/package/pnpm-lock.yaml", text: "not: [a lock" },
      ranges: { zod: "^4.4.3" },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error:
        "FAIL: read /package/pnpm-lock.yaml: the lock's lockfileVersion is missing, which is not the supported 9.0",
    });
  });

  it("fails naming a range that does not start at the locked version", () => {
    const checked = checkLockedRanges({
      lock: {
        path: "/package/pnpm-lock.yaml",
        text: "lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.4.3\n        version: 4.4.3\nsnapshots:\n  zod@4.4.3: {}\n",
      },
      ranges: { zod: "^4.4.2" },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error:
        "FAIL: the published dependency ranges do not start at the versions pnpm-lock.yaml locks: zod is published as ^4.4.2, whose floor is not the locked 4.4.3",
    });
  });

  it("fails naming a dependency the lock does not hold", () => {
    const checked = checkLockedRanges({
      lock: {
        path: "/package/pnpm-lock.yaml",
        text: "lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.4.3\n        version: 4.4.3\nsnapshots:\n  zod@4.4.3: {}\n",
      },
      ranges: { zod: "^4.4.3", other: "^1.0.0" },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error:
        "FAIL: read /package/pnpm-lock.yaml: core depends on other, which the lock does not hold",
    });
  });
});
