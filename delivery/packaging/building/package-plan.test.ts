import { describe, expect, it } from "vitest";

import {
  builtModulePath,
  documentAuthorOf,
  externalPackagesOf,
  packagePlanOf,
  piecePathsIn,
} from "./package-plan.ts";

const SOURCE_PATHS = [
  "README.md",
  "ADOPTING.md",
  "MIGRATING.md",
  "CHANGELOG.md",
  "LICENSE",
  "package.json",
  "docs/why-chain-contract.md",
  "docs/adding-a-discipline-or-mechanism.md",
  "docs/extending.md",
  "docs/typescript-7.md",
  "src/hone.ts",
  "src/tool-command.test.ts",
  "src/application/run/check/run-check.ts",
  "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
  "src/infrastructure/engines/typescript-compiler/runner/runner.test.ts",
  "src/infrastructure/engines/typescript-compiler/runner/piece-type-packages.json",
  "src/infrastructure/engines/typescript-compiler/runner/README.md",
  "src/infrastructure/engines/typescript-compiler/CD-23/piece.json",
  "src/infrastructure/engines/typescript-compiler/CD-23/export-test-sibling.ts",
  "src/infrastructure/engines/eslint/runner/runner.ts",
  "src/infrastructure/engines/eslint/CD-14/piece.json",
  "src/infrastructure/engines/eslint/CD-14/cd14/cd14.eslint-plugin.ts",
  "src/infrastructure/engines/eslint/CD-14/README.md",
  "src/infrastructure/engines/eslint/runner/test-fixtures/x/piece.json",
  "rules/README.md",
  "rules/CD-14/README.md",
  "rules/CD-14/discipline.json",
  "methods/README.md",
  "methods/lenses/naming.md",
  "src/infrastructure/upgrade/version-one-rule-sets/probe-rule-set/mechanisms/audit/PD-1/piece.json",
  "src/composition/walkthrough.integration.test.ts",
];

const AUDIT_PIECE = {
  path: "src/infrastructure/engines/typescript-compiler/CD-23/piece.json",
  text: '{ "version": 1, "discipline": "CD-23", "mechanism": "audit", "clauses": [ { "clause": "export-test-sibling", "settings": { "module": "export-test-sibling.ts" } } ] }',
};

describe("piecePathsIn", () => {
  it("lists the shipped pieces' piece.json files, never a runner folder, a test fixture or the probe rule set", () => {
    const piecePaths = piecePathsIn({ sourcePaths: SOURCE_PATHS });

    expect(piecePaths).toEqual([
      "src/infrastructure/engines/typescript-compiler/CD-23/piece.json",
      "src/infrastructure/engines/eslint/CD-14/piece.json",
    ]);
  });
});

describe("packagePlanOf", () => {
  it("builds the implementation of each named piece and ships its declaration and cases", () => {
    const sourcePaths = [
      "src/infrastructure/engines/eslint/test-switched-off/focused-tests/piece.json",
      "src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json",
      "src/infrastructure/engines/eslint/test-switched-off/focused-tests/test-switches.ts",
      "src/infrastructure/engines/eslint/test-switched-off/skipped-tests/skipped-tests.examples.json",
    ];
    const pieces = [
      {
        path: "src/infrastructure/engines/eslint/test-switched-off/focused-tests/piece.json",
        text: '{"version":2,"settings":{"pluginModule":"test-switches.ts","rule":"focused-tests"}}',
      },
      {
        path: "src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json",
        text: '{"version":2,"settings":{"rule":"skipped-tests"},"implementation":{"symptom":"test-switched-off","check":"focused-tests"}}',
      },
    ];

    const packagePlan = packagePlanOf({ sourcePaths, pieces });

    expect(packagePlan).toEqual({
      outcome: "ok",
      value: {
        entryPoints: [
          "src/hone.ts",
          "src/eslint-plugin.ts",
          "src/namespace-plugin.ts",
          "src/reused-eslint-rules.ts",
          "src/reused-typescript-eslint-rules.ts",
          "src/reused-typescript-eslint-extended-rules.ts",
          "src/rule-set.ts",
          "src/testing.ts",
          "src/walker.ts",
          "src/infrastructure/engines/eslint/test-switched-off/focused-tests/test-switches.ts",
        ],
        command: "src/hone.js",
        copied: [
          "src/infrastructure/engines/eslint/test-switched-off/skipped-tests/skipped-tests.examples.json",
        ],
        pieces: [
          {
            path: "src/infrastructure/engines/eslint/test-switched-off/focused-tests/piece.json",
            text: '{\n  "version": 2,\n  "settings": {\n    "pluginModule": "test-switches.js",\n    "rule": "focused-tests"\n  }\n}\n',
          },
          {
            path: "src/infrastructure/engines/eslint/test-switched-off/skipped-tests/piece.json",
            text: '{\n  "version": 2,\n  "settings": {\n    "rule": "skipped-tests"\n  },\n  "implementation": {\n    "symptom": "test-switched-off",\n    "check": "focused-tests"\n  }\n}\n',
          },
        ],
        exported: [
          "src/infrastructure/engines/eslint/test-switched-off/focused-tests/test-switches.js",
        ],
      },
    });
  });

  it("builds one shared implementation when either engine selects the check", () => {
    const sourcePaths = [
      "src/infrastructure/engines/eslint/name-off-its-casing/filename-case/piece.json",
      "src/infrastructure/engines/oxlint/name-off-its-casing/filename-case/piece.json",
      "src/infrastructure/engines/protocol/plugin-rules/filename-case.ts",
    ];
    const pieces = [
      {
        path: "src/infrastructure/engines/eslint/name-off-its-casing/filename-case/piece.json",
        text: '{"version":2,"moduleScope":"shared","settings":{"pluginModule":"filename-case.ts"}}',
      },
      {
        path: "src/infrastructure/engines/oxlint/name-off-its-casing/filename-case/piece.json",
        text: '{"version":2,"moduleScope":"shared","settings":{"module":"filename-case.ts"}}',
      },
    ];

    const plan = packagePlanOf({ sourcePaths, pieces });

    expect(plan).toEqual({
      outcome: "ok",
      value: {
        entryPoints: [
          "src/hone.ts",
          "src/eslint-plugin.ts",
          "src/namespace-plugin.ts",
          "src/reused-eslint-rules.ts",
          "src/reused-typescript-eslint-rules.ts",
          "src/reused-typescript-eslint-extended-rules.ts",
          "src/rule-set.ts",
          "src/testing.ts",
          "src/walker.ts",
          "src/infrastructure/engines/protocol/plugin-rules/filename-case.ts",
        ],
        command: "src/hone.js",
        copied: [],
        pieces: [
          {
            path: "src/infrastructure/engines/eslint/name-off-its-casing/filename-case/piece.json",
            text: '{\n  "version": 2,\n  "moduleScope": "shared",\n  "settings": {\n    "pluginModule": "filename-case.js"\n  }\n}\n',
          },
          {
            path: "src/infrastructure/engines/oxlint/name-off-its-casing/filename-case/piece.json",
            text: '{\n  "version": 2,\n  "moduleScope": "shared",\n  "settings": {\n    "module": "filename-case.js"\n  }\n}\n',
          },
        ],
        exported: [
          "src/infrastructure/engines/protocol/plugin-rules/filename-case.js",
          {
            specifier:
              "src/infrastructure/engines/eslint/name-off-its-casing/filename-case/eslint-plugin.js",
            module: "src/infrastructure/engines/protocol/plugin-rules/filename-case.js",
          },
        ],
      },
    });
  });

  it("exports Oxlint plugin modules for adopter configurations", () => {
    const declaration = "src/infrastructure/engines/oxlint/naming/name-format/piece.json";
    const module = "src/infrastructure/engines/oxlint/naming/name-format/plugin.ts";

    const packagePlan = packagePlanOf({
      sourcePaths: [declaration, module],
      pieces: [
        {
          path: declaration,
          text: '{"version":2,"settings":{"rule":"naming-convention","pluginNamespace":"hone-naming","module":"plugin.ts"}}',
        },
      ],
    });

    expect(packagePlan).toEqual({
      outcome: "ok",
      value: {
        entryPoints: [
          "src/hone.ts",
          "src/eslint-plugin.ts",
          "src/namespace-plugin.ts",
          "src/reused-eslint-rules.ts",
          "src/reused-typescript-eslint-rules.ts",
          "src/reused-typescript-eslint-extended-rules.ts",
          "src/rule-set.ts",
          "src/testing.ts",
          "src/walker.ts",
          "src/infrastructure/engines/oxlint/naming/name-format/plugin.ts",
        ],
        command: "src/hone.js",
        copied: [],
        pieces: [
          {
            path: "src/infrastructure/engines/oxlint/naming/name-format/piece.json",
            text: '{\n  "version": 2,\n  "settings": {\n    "rule": "naming-convention",\n    "pluginNamespace": "hone-naming",\n    "module": "plugin.js"\n  }\n}\n',
          },
        ],
        exported: ["src/infrastructure/engines/oxlint/naming/name-format/plugin.js"],
      },
    });
  });

  it("finds the module of a check that points at another check's implementation in that check's folder", () => {
    const declaration =
      "src/infrastructure/engines/walker/test-switched-off/skipped-tests/piece.json";

    const packagePlan = packagePlanOf({
      sourcePaths: [declaration],
      pieces: [
        {
          path: declaration,
          text: '{"version":2,"settings":{"module":"switches.ts"},"implementation":{"symptom":"focused","check":"focused-tests"}}',
        },
      ],
    });

    expect(packagePlan).toEqual({
      outcome: "ok",
      value: {
        entryPoints: [
          "src/hone.ts",
          "src/eslint-plugin.ts",
          "src/namespace-plugin.ts",
          "src/reused-eslint-rules.ts",
          "src/reused-typescript-eslint-rules.ts",
          "src/reused-typescript-eslint-extended-rules.ts",
          "src/rule-set.ts",
          "src/testing.ts",
          "src/walker.ts",
          "src/infrastructure/engines/walker/focused/focused-tests/switches.ts",
        ],
        command: "src/hone.js",
        copied: [],
        pieces: [
          {
            path: "src/infrastructure/engines/walker/test-switched-off/skipped-tests/piece.json",
            text: '{\n  "version": 2,\n  "settings": {\n    "module": "switches.js"\n  },\n  "implementation": {\n    "symptom": "focused",\n    "check": "focused-tests"\n  }\n}\n',
          },
        ],
        exported: [],
      },
    });
  });

  it("builds the one command, each public entry, each runner and each piece module a shipped piece names, copies the documents and pages a check reads, rewrites each piece's module paths and exports the built plugin modules", () => {
    const eslintPiece = {
      path: "src/infrastructure/engines/eslint/CD-14/piece.json",
      text: '{ "version": 1, "discipline": "CD-14", "mechanism": "eslint", "clauses": [ { "clause": "class-syntax", "settings": { "pluginNamespace": "hone", "pluginModule": "cd14/cd14.eslint-plugin.ts", "rule": "no-class" } }, { "clause": "static-only-class", "settings": { "pluginNamespace": "hone", "pluginModule": "cd14/cd14.eslint-plugin.ts", "rule": "static" } } ] }',
    };

    const plan = packagePlanOf({ sourcePaths: SOURCE_PATHS, pieces: [AUDIT_PIECE, eslintPiece] });

    expect(plan).toEqual({
      outcome: "ok",
      value: {
        entryPoints: [
          "src/hone.ts",
          "src/eslint-plugin.ts",
          "src/namespace-plugin.ts",
          "src/reused-eslint-rules.ts",
          "src/reused-typescript-eslint-rules.ts",
          "src/reused-typescript-eslint-extended-rules.ts",
          "src/rule-set.ts",
          "src/testing.ts",
          "src/walker.ts",
          "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
          "src/infrastructure/engines/eslint/runner/runner.ts",
          "src/infrastructure/engines/typescript-compiler/CD-23/export-test-sibling.ts",
          "src/infrastructure/engines/eslint/CD-14/cd14/cd14.eslint-plugin.ts",
        ],
        command: "src/hone.js",
        copied: [
          "README.md",
          "ADOPTING.md",
          "MIGRATING.md",
          "CHANGELOG.md",
          "LICENSE",
          "docs/why-chain-contract.md",
          "docs/adding-a-discipline-or-mechanism.md",
          "docs/extending.md",
          "docs/typescript-7.md",
          "src/infrastructure/engines/typescript-compiler/runner/README.md",
          "src/infrastructure/engines/eslint/CD-14/README.md",
          "rules/README.md",
          "rules/CD-14/README.md",
          "rules/CD-14/discipline.json",
          "methods/README.md",
          "methods/lenses/naming.md",
        ],
        pieces: [
          {
            path: "src/infrastructure/engines/typescript-compiler/CD-23/piece.json",
            text: '{\n  "version": 1,\n  "discipline": "CD-23",\n  "mechanism": "audit",\n  "clauses": [\n    {\n      "clause": "export-test-sibling",\n      "settings": {\n        "module": "export-test-sibling.js"\n      }\n    }\n  ]\n}\n',
          },
          {
            path: "src/infrastructure/engines/eslint/CD-14/piece.json",
            text: '{\n  "version": 1,\n  "discipline": "CD-14",\n  "mechanism": "eslint",\n  "clauses": [\n    {\n      "clause": "class-syntax",\n      "settings": {\n        "pluginNamespace": "hone",\n        "pluginModule": "cd14/cd14.eslint-plugin.js",\n        "rule": "no-class"\n      }\n    },\n    {\n      "clause": "static-only-class",\n      "settings": {\n        "pluginNamespace": "hone",\n        "pluginModule": "cd14/cd14.eslint-plugin.js",\n        "rule": "static"\n      }\n    }\n  ]\n}\n',
          },
        ],
        exported: ["src/infrastructure/engines/eslint/CD-14/cd14/cd14.eslint-plugin.js"],
      },
    });
  });

  it.each([
    {
      shape: "a top-level process entry",
      sourcePath: "src/x.process.ts",
      entryPoints: [
        "src/hone.ts",
        "src/eslint-plugin.ts",
        "src/namespace-plugin.ts",
        "src/reused-eslint-rules.ts",
        "src/reused-typescript-eslint-rules.ts",
        "src/reused-typescript-eslint-extended-rules.ts",
        "src/rule-set.ts",
        "src/testing.ts",
        "src/walker.ts",
        "src/x.process.ts",
      ],
    },
    {
      shape: "an engine's runner entry",
      sourcePath: "src/infrastructure/engines/walker/runner/runner.ts",
      entryPoints: [
        "src/hone.ts",
        "src/eslint-plugin.ts",
        "src/namespace-plugin.ts",
        "src/reused-eslint-rules.ts",
        "src/reused-typescript-eslint-rules.ts",
        "src/reused-typescript-eslint-extended-rules.ts",
        "src/rule-set.ts",
        "src/testing.ts",
        "src/walker.ts",
        "src/infrastructure/engines/walker/runner/runner.ts",
      ],
    },
  ])("builds $shape as a process entry", ({ sourcePath, entryPoints }) => {
    const planned = packagePlanOf({ sourcePaths: [sourcePath], pieces: [] });

    expect(planned).toEqual({
      outcome: "ok",
      value: { entryPoints, command: "src/hone.js", copied: [], pieces: [], exported: [] },
    });
  });

  it.each([
    { shape: "a plain top-level module", sourcePath: "src/x.ts" },
    { shape: "a process entry nested below the top of src", sourcePath: "src/a/b.process.ts" },
  ])("leaves $shape out of the entry points", ({ sourcePath }) => {
    const planned = packagePlanOf({ sourcePaths: [sourcePath], pieces: [] });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        entryPoints: [
          "src/hone.ts",
          "src/eslint-plugin.ts",
          "src/namespace-plugin.ts",
          "src/reused-eslint-rules.ts",
          "src/reused-typescript-eslint-rules.ts",
          "src/reused-typescript-eslint-extended-rules.ts",
          "src/rule-set.ts",
          "src/testing.ts",
          "src/walker.ts",
        ],
        command: "src/hone.js",
        copied: [],
        pieces: [],
        exported: [],
      },
    });
  });

  it("rewrites only the module keys of each clause's settings, leaving a rule option or top-level field of that name alone", () => {
    const piece = {
      path: "src/infrastructure/engines/eslint/CD-14/piece.json",
      text: '{ "version": 1, "module": "top.ts", "settings": { "module": "top-setting.ts" }, "clauses": [ { "clause": "class-syntax", "module": "clause.ts", "settings": { "pluginNamespace": "hone", "pluginModule": "cd14/cd14.eslint-plugin.ts", "rule": "no-class", "options": [ { "module": "option.ts" } ] } } ] }',
    };

    const packagePlan = packagePlanOf({ sourcePaths: SOURCE_PATHS, pieces: [piece] });

    expect(packagePlan).toEqual({
      outcome: "ok",
      value: {
        entryPoints: [
          "src/hone.ts",
          "src/eslint-plugin.ts",
          "src/namespace-plugin.ts",
          "src/reused-eslint-rules.ts",
          "src/reused-typescript-eslint-rules.ts",
          "src/reused-typescript-eslint-extended-rules.ts",
          "src/rule-set.ts",
          "src/testing.ts",
          "src/walker.ts",
          "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
          "src/infrastructure/engines/eslint/runner/runner.ts",
          "src/infrastructure/engines/eslint/CD-14/cd14/cd14.eslint-plugin.ts",
        ],
        command: "src/hone.js",
        copied: [
          "README.md",
          "ADOPTING.md",
          "MIGRATING.md",
          "CHANGELOG.md",
          "LICENSE",
          "docs/why-chain-contract.md",
          "docs/adding-a-discipline-or-mechanism.md",
          "docs/extending.md",
          "docs/typescript-7.md",
          "src/infrastructure/engines/typescript-compiler/runner/README.md",
          "src/infrastructure/engines/eslint/CD-14/README.md",
          "rules/README.md",
          "rules/CD-14/README.md",
          "rules/CD-14/discipline.json",
          "methods/README.md",
          "methods/lenses/naming.md",
        ],
        pieces: [
          {
            path: "src/infrastructure/engines/eslint/CD-14/piece.json",
            text: '{\n  "version": 1,\n  "module": "top.ts",\n  "settings": {\n    "module": "top-setting.ts"\n  },\n  "clauses": [\n    {\n      "clause": "class-syntax",\n      "module": "clause.ts",\n      "settings": {\n        "pluginNamespace": "hone",\n        "pluginModule": "cd14/cd14.eslint-plugin.js",\n        "rule": "no-class",\n        "options": [\n          {\n            "module": "option.ts"\n          }\n        ]\n      }\n    }\n  ]\n}\n',
          },
        ],
        exported: ["src/infrastructure/engines/eslint/CD-14/cd14/cd14.eslint-plugin.js"],
      },
    });
  });

  it("is piece-invalid naming the piece when a piece.json is not JSON", () => {
    const packagePlan = packagePlanOf({
      sourcePaths: SOURCE_PATHS,
      pieces: [{ path: AUDIT_PIECE.path, text: "{ clauses" }],
    });

    expect(packagePlan).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        path: AUDIT_PIECE.path,
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });

  it("is piece-invalid naming the piece when a piece.json has no clauses", () => {
    const packagePlan = packagePlanOf({
      sourcePaths: SOURCE_PATHS,
      pieces: [{ path: AUDIT_PIECE.path, text: "{}" }],
    });

    expect(packagePlan).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        path: AUDIT_PIECE.path,
        detail: { kind: "parser-text", parser: "zod", text: expect.any(String) },
      },
    });
  });
});

describe("builtModulePath", () => {
  it("swaps a source module's .ts for the built .js", () => {
    const path = builtModulePath({ path: "cd1/cd1.eslint-plugin.ts" });

    expect(path).toBe("cd1/cd1.eslint-plugin.js");
  });

  it("keeps a path that names no source module", () => {
    const path = builtModulePath({ path: "rules/CD-1/discipline.json" });

    expect(path).toBe("rules/CD-1/discipline.json");
  });
});

describe("externalPackagesOf", () => {
  it("keeps each declared package and every subpath of it outside the bundle", () => {
    const externalPackages = externalPackagesOf({
      packages: ["eslint", "@typescript-eslint/parser", "zod"],
    });

    expect(externalPackages).toEqual([
      "eslint",
      "eslint/*",
      "@typescript-eslint/parser",
      "@typescript-eslint/parser/*",
      "zod",
      "zod/*",
    ]);
  });
});

describe("documentAuthorOf", () => {
  it.each([
    { path: "CHANGELOG.md", author: "release" },
    { path: "README.md", author: "maintainer" },
    { path: "rules/CHANGELOG.md", author: "maintainer" },
  ])("says $path is written by the $author", ({ path, author }) => {
    const documentAuthor = documentAuthorOf({ path });

    expect(documentAuthor).toBe(author);
  });
});
