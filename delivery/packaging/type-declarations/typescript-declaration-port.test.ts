import { assert, describe, expect, it, vi } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import {
  createDefaultTypeScriptDeclarationPort,
  createTypeScriptDeclarationPort,
  mapWrittenFilesToDeclarations,
  publishedDeclarationText,
} from "./typescript-declaration-port.ts";

const REPO_ROOT = `${import.meta.dirname}/../../..`;

const port = createDefaultTypeScriptDeclarationPort();

const emitted = (request: { readonly entryPoints: readonly string[] }) =>
  port.emit({ sourceRoot: REPO_ROOT, entryPoints: request.entryPoints });

describe("the TypeScript declaration port, emitting in memory with the repository's own TypeScript and tsconfig (CD-47: nothing is spawned or written)", () => {
  it("emits a declaration per source module the entries import, and nothing else, with .js specifiers, values, type aliases and private unique symbols kept", async () => {
    const entriesEmit = await emitted({
      entryPoints: [
        "src/domain/repository/exclusion.ts",
        "src/domain/repository/repo-path-types.ts",
        "src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts",
        "src/domain/repository/branded.ts",
      ],
    });

    expect(entriesEmit).toEqual({
      outcome: "ok",
      value: {
        diagnostics: [],
        declarations: [
          {
            path: "src/domain/repository/branded.d.ts",
            specifiers: [],
            refusals: [],
            text: expect.stringContaining("declare const brandName: unique symbol;"),
          },
          {
            path: "src/domain/repository/exclusion.d.ts",
            specifiers: ["./repo-path-types.js"],
            refusals: [],
            text: expect.stringContaining('from "./repo-path-types.js"'),
          },
          {
            path: "src/domain/repository/repo-path-types.d.ts",
            specifiers: ["./branded.js"],
            refusals: [],
            text: expect.stringContaining('from "./branded.js"'),
          },
          {
            path: "src/infrastructure/engines/walker/runner/toolchain/typescript-parse.d.ts",
            specifiers: ["typescript"],
            refusals: [],
            text: expect.stringMatching(
              /^(?=[\s\S]*export declare const defaultTypeScriptModules: TypeScriptModules;)(?=[\s\S]*export type SyntaxApi = typeof typescript;)/u,
            ),
          },
        ],
      },
    });
  });

  it("reports a diagnostic for an entry that does not exist", async () => {
    const emission = emitted({ entryPoints: ["src/domain/repository/missing.ts"] });

    await expect(emission).resolves.toEqual({
      outcome: "ok",
      value: { diagnostics: [expect.stringContaining("missing.ts")], declarations: [] },
    });
  });
});

describe("the TypeScript declaration port when TypeScript cannot be loaded", () => {
  it("names each failure on its own line", async () => {
    const load = vi
      .fn<Parameters<typeof createTypeScriptDeclarationPort>[0]["load"]>()
      .mockResolvedValue({
        outcome: "failed",
        error: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          {
            kind: "plugin-conflict",
            detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
          },
        ],
      });

    const emission = await createTypeScriptDeclarationPort({ load }).emit({
      sourceRoot: REPO_ROOT,
      entryPoints: [],
    });

    expect(emission).toEqual({
      outcome: "failed",
      error: {
        kind: "declarations-failed",
        detail: expect.stringMatching(/^[^\n]*\btool-failed\n[^\n]*\bplugin-conflict$/u),
      },
    });
  });
});

const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({ installRoot: REPO_ROOT, installForm: "source" }),
});
describe("the typescript line of the development install", () => {
  it("loads TypeScript 6", () => {
    assert(loadedParsePort.outcome === "ok");

    const version = loadedParsePort.value.syntaxApi.version;

    expect(version).toMatch(/^6\./u);
  });
});

describe("publishedDeclarationText, over declaration text parsed and printed with the repository's own TypeScript", () => {
  it("drops exported values and export assignments, and keeps types and private declarations", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: "export declare const answer: 1;\nexport declare function ask(): void;\nexport declare class Asker {\n}\nexport declare enum Mood {\n    Calm = 0\n}\nexport default answer;\nexport type Answer = 1;\ndeclare const brand: unique symbol;\n",
    });

    expect(declarationText).toEqual({
      text: "export type Answer = 1;\ndeclare const brand: unique symbol;\n",
      refusals: [],
    });
  });

  it("refuses direct and qualified type queries of a dropped local value", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const namesDroppedValue = expect.stringMatching(
      /^src\/settings\/conventions\.d\.ts: .*LAYER_ROLES/u,
    );

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "src/settings/conventions.d.ts",
      role: "internal",
      text:
        'export declare const LAYER_ROLES: readonly ["domain", "application"];\n' +
        "export type LayerRole = (typeof LAYER_ROLES)[number];\n" +
        "export type LayerRoleCount = typeof LAYER_ROLES.length;\n",
    });

    expect(declarationText).toEqual({
      text: "export {};\n",
      refusals: [namesDroppedValue, namesDroppedValue],
    });
  });

  it("publishes a closed union and a query of a same-named parameter", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "src/settings/conventions.d.ts",
      role: "internal",
      text:
        'export declare const LAYER_ROLES: readonly ["domain", "application"];\n' +
        'export type LayerRole = "domain" | "application";\n' +
        "declare function useRole(LAYER_ROLES: LayerRole): typeof LAYER_ROLES;\n",
    });

    expect(declarationText).toEqual({
      text:
        'export type LayerRole = "domain" | "application";\n' +
        "declare function useRole(LAYER_ROLES: LayerRole): typeof LAYER_ROLES;\n",
      refusals: [],
    });
  });

  it("leaves a value out of a local export list, drops a list naming only values, and keeps the types beside them", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: "declare const answer = 1;\ntype Answer = number;\nexport { answer, Answer };\nexport { answer as reply };\n",
    });

    expect(declarationText).toEqual({
      text: "declare const answer = 1;\ntype Answer = number;\nexport { Answer };\n",
      refusals: [],
    });
  });
});

describe("publishedDeclarationText, for an entry declaration", () => {
  it("keeps the values an entry exports, typed by what it imports as types", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "api/testing.d.ts",
      role: "entry",
      text: 'import type { Ask } from "./other.js";\nexport declare const ask: Ask;\nexport declare function reply(): void;\nexport type Answer = 1;\n',
    });

    expect(declarationText).toEqual({
      text: 'import type { Ask } from "./other.js";\nexport declare const ask: Ask;\nexport declare function reply(): void;\nexport type Answer = 1;\n',
      refusals: [],
    });
  });

  it("keeps a default export naming a private value, the module's runtime default now declared", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "api/eslint-plugin.d.ts",
      role: "entry",
      text: "export type Plugin = 1;\ndeclare const plugin: Plugin;\nexport default plugin;\n",
    });

    expect(declarationText).toEqual({
      text: "export type Plugin = 1;\ndeclare const plugin: Plugin;\nexport default plugin;\n",
      refusals: [],
    });
  });

  it("drops an export equals naming a private value of the entry", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "api/eslint-plugin.d.ts",
      role: "entry",
      text: "export type Plugin = 1;\ndeclare const plugin: Plugin;\nexport = plugin;\n",
    });

    expect(declarationText).toEqual({
      text: "export type Plugin = 1;\ndeclare const plugin: Plugin;\n",
      refusals: [],
    });
  });

  it("drops a default export naming a private value of an internal file", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "core/plugin.d.ts",
      role: "internal",
      text: "export type Plugin = 1;\ndeclare const plugin: Plugin;\nexport default plugin;\n",
    });

    expect(declarationText).toEqual({
      text: "export type Plugin = 1;\ndeclare const plugin: Plugin;\n",
      refusals: [],
    });
  });

  it("drops a default export naming no private value of the entry", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "api/eslint-plugin.d.ts",
      role: "entry",
      text: "export type Plugin = 1;\nexport default other;\n",
    });

    expect(declarationText).toEqual({ text: "export type Plugin = 1;\n", refusals: [] });
  });

  it("still refuses a value re-export, whose module declares no values", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "api/audit.d.ts",
      role: "entry",
      text: 'export { answer } from "./other.js";\n',
    });

    expect(declarationText).toEqual({
      text: "export {};\n",
      refusals: [
        "api/audit.d.ts: a value re-export from ./other.js; a shipped declaration may hold only type declarations, type-only imports and type-only exports",
      ],
    });
  });
});

describe("the TypeScript declaration port, emitting an entry that exports values", () => {
  it("keeps the entry's values and leaves out the values of what it imports", async () => {
    const emit = await emitted({
      entryPoints: ["src/infrastructure/engines/walker/runner/pieces/code-text.ts"],
    });

    expect(emit).toEqual({
      outcome: "ok",
      value: {
        diagnostics: [],
        declarations: [
          {
            path: "src/infrastructure/engines/walker/runner/pieces/code-text.d.ts",
            specifiers: ["../toolchain/typescript-parse.js"],
            refusals: [],
            text: expect.stringContaining("export declare const createCodeLines: (request: {"),
          },
          {
            path: "src/infrastructure/engines/walker/runner/toolchain/typescript-parse.d.ts",
            specifiers: ["typescript"],
            refusals: [],
            text: expect.not.stringContaining("defaultTypeScriptModules"),
          },
        ],
      },
    });
  });
});

describe("mapWrittenFilesToDeclarations", () => {
  it("publishes the declaration files written in code-unit order, so an upper-case module comes before a lower-case one", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const written = new Map([
      ["src/alpha.d.ts", "export type Alpha = 1;\n"],
      ["src/alpha.js", "export {};\n"],
      ["src/Zeta.d.ts", "export type Zeta = 1;\n"],
    ]);

    const declarations = mapWrittenFilesToDeclarations({
      syntaxApi,
      written,
      entryDeclarations: new Set(),
    });

    expect(declarations).toEqual([
      { path: "src/Zeta.d.ts", text: "export type Zeta = 1;\n", specifiers: [], refusals: [] },
      { path: "src/alpha.d.ts", text: "export type Alpha = 1;\n", specifiers: [], refusals: [] },
    ]);
  });
});

describe("mapWrittenFilesToDeclarations, carrying a refusal", () => {
  it("keeps the refusals the published text gives each declaration", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const written = new Map([["src/entry.d.ts", 'export * from "./other.js";\n']]);

    const declarations = mapWrittenFilesToDeclarations({
      syntaxApi,
      written,
      entryDeclarations: new Set(),
    });

    expect(declarations).toEqual([
      {
        path: "src/entry.d.ts",
        text: "export {};\n",
        specifiers: [],
        refusals: [expect.stringMatching(/^src\/entry\.d\.ts: /u)],
      },
    ]);
  });
});

describe("publishedDeclarationText, refusing what a shipped declaration may not hold", () => {
  it("refuses every value re-export from another module and keeps a type-only one", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: 'export * from "./other.js";\nexport * as other from "./other.js";\nexport { answer } from "./other.js";\nexport type { Answer } from "./other.js";\n',
    });

    expect(declarationText).toEqual({
      text: 'export type { Answer } from "./other.js";\n',
      refusals: [
        "entry.d.ts: a value re-export from ./other.js; a shipped declaration may hold only type declarations, type-only imports and type-only exports",
        "entry.d.ts: a value re-export from ./other.js; a shipped declaration may hold only type declarations, type-only imports and type-only exports",
        "entry.d.ts: a value re-export from ./other.js; a shipped declaration may hold only type declarations, type-only imports and type-only exports",
      ],
    });
  });

  it("refuses a value imported and exported again, and an import-equals, as it refuses a value re-export", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: 'import { answer } from "./other.js";\nexport { answer };\nimport reply = require("./other.js");\nexport { reply };\n',
    });

    expect(declarationText).toEqual({
      text: "export {};\n",
      refusals: [
        "entry.d.ts: a value import from ./other.js; a shipped declaration may hold only type declarations, type-only imports and type-only exports",
        'entry.d.ts: "answer" is exported but is not a type declared or imported as a type here; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: the import-equals "reply"; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: "reply" is exported but is not a type declared or imported as a type here; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
      ],
    });
  });

  it("refuses a side-effect import as a value import", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: 'import "./other.js";\nexport type Answer = 1;\n',
    });

    expect(declarationText).toEqual({
      text: "export type Answer = 1;\n",
      refusals: [
        "entry.d.ts: a value import from ./other.js; a shipped declaration may hold only type declarations, type-only imports and type-only exports",
      ],
    });
  });

  it("keeps a type imported as a type and exported again", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: 'import type { Answer } from "./other.js";\nexport { Answer };\n',
    });

    expect(declarationText).toEqual({
      text: 'import type { Answer } from "./other.js";\nexport { Answer };\n',
      refusals: [],
    });
  });

  it.each([
    { form: "default", text: 'import type Answer from "./other.js";\nexport { Answer };\n' },
    {
      form: "namespace",
      text: 'import type * as Answers from "./other.js";\nexport { Answers };\n',
    },
  ])("keeps a $form import of types and exports its name again", ({ text }) => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text,
    });

    expect(declarationText).toEqual({ text, refusals: [] });
  });

  it("keeps an import whose every name is a type, and exports its names again", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: 'import { type Answer, type Ask } from "./other.js";\nexport { Answer, Ask };\n',
    });

    expect(declarationText).toEqual({
      text: 'import { type Answer, type Ask } from "./other.js";\nexport { Answer, Ask };\n',
      refusals: [],
    });
  });

  it("refuses namespaces, global and module augmentations, an exported import-equals and a global namespace export, exported or not", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: 'export declare namespace Space {\n    const inner: 1;\n}\ndeclare namespace Hidden {\n}\nexport { Hidden };\ndeclare global {\n    var answer: 1;\n}\ndeclare module "other" {\n    export const answer: 1;\n}\nexport import Alias = Space;\nexport as namespace Hone;\n',
    });

    expect(declarationText).toEqual({
      text: "export {};\n",
      refusals: [
        'entry.d.ts: the module declaration "Space"; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: the module declaration "Hidden"; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: "Hidden" is exported but is not a type declared or imported as a type here; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: the module declaration "global"; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: the module declaration "other"; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: the import-equals "Alias"; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
        'entry.d.ts: "export as namespace Hone"; a shipped declaration may hold only type declarations, type-only imports and type-only exports',
      ],
    });
  });
});

describe("publishedDeclarationText, keeping a file a module", () => {
  it("marks a module whose every statement was dropped as a module still", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: "export declare const answer: 1;\n",
    });

    expect(declarationText).toEqual({ text: "export {};\n", refusals: [] });
  });

  it("keeps an empty module marker so a types-only file stays a module", () => {
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;

    const declarationText = publishedDeclarationText({
      syntaxApi,
      path: "entry.d.ts",
      role: "internal",
      text: "type Local = 1;\nexport {};\n",
    });

    expect(declarationText).toEqual({ text: "type Local = 1;\nexport {};\n", refusals: [] });
  });
});
