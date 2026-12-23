import { assert, describe, expect, it } from "vitest";

import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ConfigDiagnostic } from "../../../../../domain/runner/runner-result-types.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
  type TypeScriptPeers,
  typeScriptPeersNamed,
} from "../../runner/toolchain/typescript-toolchain.ts";
import type { OptionSettings, ResolvedConfig } from "./compiler-options-resolution.ts";
import { createTypeScriptCompilerOptionsResolution } from "./typescript-compiler-options.ts";

const DEVELOPMENT_ROOT = `${import.meta.dirname}/../../../../../..`;

const CURRENT_PEERS = defaultTypeScriptPeers({
  installRoot: DEVELOPMENT_ROOT,
  installForm: "source",
});

const FLOOR_PEERS: TypeScriptPeers = typeScriptPeersNamed({
  installRoot: DEVELOPMENT_ROOT,
  installForm: "source",
  packageName: "typescript-floor",
});

const LEAF = "packages/a/tsconfig.json";

const UNSET: OptionSettings = {
  strict: "unset",
  noUncheckedIndexedAccess: "unset",
  exactOptionalPropertyTypes: "unset",
  noImplicitOverride: "unset",
  noFallthroughCasesInSwitch: "unset",
  noPropertyAccessFromIndexSignature: "unset",
  useUnknownInCatchVariables: "unset",
};

const STRICTEST_TEXT = `{
  // comments and trailing commas, as TypeScript accepts them
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "noPropertyAccessFromIndexSignature": true,
  },
}
`;

const STRICTEST_SETTINGS: OptionSettings = {
  ...UNSET,
  strict: "on",
  noUncheckedIndexedAccess: "on",
  exactOptionalPropertyTypes: "on",
  noImplicitOverride: "on",
  noFallthroughCasesInSwitch: "on",
  noPropertyAccessFromIndexSignature: "on",
};

const STRICTEST_PACKAGE = {
  "node_modules/@tsconfig/strictest/package.json":
    '{ "name": "@tsconfig/strictest", "version": "2.0.5" }',
  "node_modules/@tsconfig/strictest/tsconfig.json": STRICTEST_TEXT,
};

const ALL_ON = {
  strict: "on",
  noUncheckedIndexedAccess: "on",
  exactOptionalPropertyTypes: "on",
  noImplicitOverride: "on",
  noFallthroughCasesInSwitch: "on",
  noPropertyAccessFromIndexSignature: "on",
  useUnknownInCatchVariables: "on",
} as const;

const ALL_OFF = {
  strict: "off",
  noUncheckedIndexedAccess: "off",
  exactOptionalPropertyTypes: "off",
  noImplicitOverride: "off",
  noFallthroughCasesInSwitch: "off",
  noPropertyAccessFromIndexSignature: "off",
  useUnknownInCatchVariables: "off",
} as const;

const STRICT_BY_DEFAULT: ResolvedConfig = {
  kind: "resolved",
  effective: { ...ALL_OFF, strict: "on", useUnknownInCatchVariables: "on" },
  bases: [],
};

const LOOSE_BY_DEFAULT: ResolvedConfig = { kind: "resolved", effective: ALL_OFF, bases: [] };

const UNDER_A_STRICT_BASE: ResolvedConfig = {
  kind: "resolved",
  effective: { ...ALL_OFF, strict: "on", useUnknownInCatchVariables: "on" },
  bases: [{ file: "tsconfig.base.json", settings: { ...UNSET, strict: "on" } }],
};

const COMPILES_NOTHING: ResolvedConfig = { kind: "compiles-nothing" };

const createResolvedConfig = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly texts: Readonly<Record<string, string>>;
  readonly file: RepoPath;
}): ResolvedConfig =>
  createTypeScriptCompilerOptionsResolution({
    syntaxApi: request.syntaxApi,
    disk: textsDisk({ root: "/repository", texts: request.texts }),
  }).resolve({ file: request.file });

describe("createTypeScriptCompilerOptionsResolution resolving what a tsconfig.json extends", () => {
  it("follows a relative extends to a base that turns every option on", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]:
          '{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist" } }',
        "tsconfig.base.json": STRICTEST_TEXT,
      },
    });

    expect(resolved).toEqual({
      kind: "resolved",
      effective: ALL_ON,
      bases: [{ file: "tsconfig.base.json", settings: STRICTEST_SETTINGS }],
    });
  });

  it("follows a package-name base under node_modules", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "extends": "@tsconfig/strictest/tsconfig.json" }',
        ...STRICTEST_PACKAGE,
      },
    });

    expect(resolved).toEqual({
      kind: "resolved",
      effective: ALL_ON,
      bases: [
        { file: "node_modules/@tsconfig/strictest/tsconfig.json", settings: STRICTEST_SETTINGS },
      ],
    });
  });

  it("follows a workspace package's base reached through node_modules", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "extends": "@acme/config/strict.json" }',
        "node_modules/@acme/config/package.json": '{ "name": "@acme/config", "version": "0.0.0" }',
        "node_modules/@acme/config/strict.json": '{ "compilerOptions": { "strict": false } }',
      },
    });

    expect(resolved).toEqual({
      kind: "resolved",
      effective: {
        strict: "off",
        noUncheckedIndexedAccess: "off",
        exactOptionalPropertyTypes: "off",
        noImplicitOverride: "off",
        noFallthroughCasesInSwitch: "off",
        noPropertyAccessFromIndexSignature: "off",
        useUnknownInCatchVariables: "off",
      },
      bases: [
        { file: "node_modules/@acme/config/strict.json", settings: { ...UNSET, strict: "off" } },
      ],
    });
  });
});

describe("createTypeScriptCompilerOptionsResolution applying the bases of a chain in TypeScript's order", () => {
  it("applies an array of bases in order, so a later base turns an option back off", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "extends": ["@tsconfig/strictest/tsconfig.json", "../../configs/loose.json"] }',
        "configs/loose.json": '{ "compilerOptions": { "noUncheckedIndexedAccess": false } }',
        ...STRICTEST_PACKAGE,
      },
    });

    expect(resolved).toEqual({
      kind: "resolved",
      effective: { ...ALL_ON, noUncheckedIndexedAccess: "off" },
      bases: [
        { file: "node_modules/@tsconfig/strictest/tsconfig.json", settings: STRICTEST_SETTINGS },
        { file: "configs/loose.json", settings: { ...UNSET, noUncheckedIndexedAccess: "off" } },
      ],
    });
  });

  it("sees an option a base turns on and a base further down the chain turns off", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "extends": "../../configs/package.json" }',
        "configs/package.json":
          '{ "extends": "./shared.json", "compilerOptions": { "noImplicitOverride": false } }',
        "configs/shared.json": STRICTEST_TEXT,
      },
    });

    expect(resolved).toEqual({
      kind: "resolved",
      effective: { ...ALL_ON, noImplicitOverride: "off" },
      bases: [
        { file: "configs/package.json", settings: { ...UNSET, noImplicitOverride: "off" } },
        { file: "configs/shared.json", settings: STRICTEST_SETTINGS },
      ],
    });
  });
});

describe("createTypeScriptCompilerOptionsResolution reading strict's defaults as the installed TypeScript does", () => {
  it.each([
    { line: "current", peers: CURRENT_PEERS, defaulted: "on" },
    { line: "floor", peers: FLOOR_PEERS, defaulted: "off" },
  ])(
    "resolves strict and useUnknownInCatchVariables, set nowhere, to $defaulted on the $line TypeScript line",
    async ({ peers, defaulted }) => {
      const leaf = createRepoPath(LEAF);
      assert(leaf.outcome === "ok");
      const loaded = await loadParsePort({ peers });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;

      const resolved = createResolvedConfig({
        file: leaf.value,
        syntaxApi,
        texts: { [LEAF]: '{ "compilerOptions": { "outDir": "dist" } }' },
      });

      expect(resolved).toEqual({
        kind: "resolved",
        effective: {
          strict: defaulted,
          noUncheckedIndexedAccess: "off",
          exactOptionalPropertyTypes: "off",
          noImplicitOverride: "off",
          noFallthroughCasesInSwitch: "off",
          noPropertyAccessFromIndexSignature: "off",
          useUnknownInCatchVariables: defaulted,
        },
        bases: [],
      });
    },
  );

  it("turns useUnknownInCatchVariables off with a base's strict = false", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "extends": "../../tsconfig.base.json" }',
        "tsconfig.base.json": '{ "compilerOptions": { "strict": false } }',
      },
    });

    expect(resolved).toEqual({
      kind: "resolved",
      effective: ALL_OFF,
      bases: [{ file: "tsconfig.base.json", settings: { ...UNSET, strict: "off" } }],
    });
  });
});

const UNRESOLVABLE: readonly {
  readonly name: string;
  readonly extendsValue: string;
  readonly texts: Readonly<Record<string, string>>;
  readonly diagnostic: ConfigDiagnostic;
}[] = [
  {
    name: "a base file that is missing",
    extendsValue: '"../../missing.json"',
    texts: {},
    diagnostic: {
      code: 5083,
      message: {
        kind: "parser-text",
        parser: "typescript",
        text: "Cannot read file 'missing.json'.",
      },
    },
  },
  {
    name: "a base package that is not installed",
    extendsValue: '"@tsconfig/absent/tsconfig.json"',
    texts: {},
    diagnostic: {
      code: 6053,
      message: {
        kind: "parser-text",
        parser: "typescript",
        text: "File '@tsconfig/absent/tsconfig.json' not found.",
      },
    },
  },
  {
    name: "bases that extend each other",
    extendsValue: '"../../configs/one.json"',
    texts: {
      "configs/one.json": '{ "extends": "./two.json" }',
      "configs/two.json": '{ "extends": "./one.json" }',
    },
    diagnostic: {
      code: 18000,
      message: {
        kind: "parser-text",
        parser: "typescript",
        text: "Circularity detected while resolving configuration: packages/a/tsconfig.json -> configs/one.json -> configs/two.json -> configs/one.json",
      },
    },
  },
  {
    name: "a configDir path in extends that TypeScript cannot find",
    extendsValue: `"\${configDir}/../../tsconfig.base.json"`,
    texts: { "tsconfig.base.json": STRICTEST_TEXT },
    diagnostic: {
      code: 6053,
      message: {
        kind: "parser-text",
        parser: "typescript",
        text: `File '\${configDir}/../../tsconfig.base.json' not found.`,
      },
    },
  },
];

describe("createTypeScriptCompilerOptionsResolution reporting a configuration TypeScript cannot resolve", () => {
  it.each(UNRESOLVABLE)(
    "is unresolved, with TypeScript's diagnostic, for $name",
    async ({ extendsValue, texts, diagnostic }) => {
      const leaf = createRepoPath(LEAF);
      assert(leaf.outcome === "ok");
      const loaded = await loadParsePort({ peers: CURRENT_PEERS });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;

      const resolved = createResolvedConfig({
        file: leaf.value,
        syntaxApi,
        texts: { [LEAF]: `{ "extends": ${extendsValue} }`, ...texts },
      });

      expect(resolved).toEqual({ kind: "unresolved", diagnostics: [diagnostic] });
    },
  );

  it("is unresolved for an array of bases on the floor TypeScript line, which takes one base only", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: FLOOR_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "extends": ["../../tsconfig.base.json"] }',
        "tsconfig.base.json": STRICTEST_TEXT,
      },
    });

    expect(resolved).toEqual({
      kind: "unresolved",
      diagnostics: [
        {
          code: 5024,
          message: {
            kind: "parser-text",
            parser: "typescript",
            text: "Compiler option 'extends' requires a value of type string.",
          },
        },
      ],
    });
  });

  it("is resolved for a tsconfig.json whose include matches no file, since the check reads no source files", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: { [LEAF]: '{ "include": ["src"], "compilerOptions": { "strict": true } }' },
    });

    expect(resolved).toEqual(STRICT_BY_DEFAULT);
  });
});

describe("createTypeScriptCompilerOptionsResolution telling a tsconfig.json that compiles no files", () => {
  it.each([
    { line: "current", peers: CURRENT_PEERS },
    { line: "floor", peers: FLOOR_PEERS },
  ])(
    "says a solution-style tsconfig.json with an empty files list and only references compiles nothing on the $line TypeScript line",
    async ({ peers }) => {
      const leaf = createRepoPath(LEAF);
      assert(leaf.outcome === "ok");
      const loaded = await loadParsePort({ peers });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;

      const resolved = createResolvedConfig({
        file: leaf.value,
        syntaxApi,
        texts: {
          [LEAF]:
            '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }] }',
        },
      });

      expect(resolved).toEqual({
        kind: "compiles-nothing",
      });
    },
  );

  it("says a tsconfig.json compiles nothing when the empty files list comes from its base", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "extends": "../../configs/solution.json" }',
        "configs/solution.json": '{ "files": [] }',
      },
    });

    expect(resolved).toEqual({ kind: "compiles-nothing" });
  });

  it("resolves a tsconfig.json that lists files of its own", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: {
        [LEAF]: '{ "files": ["src/index.ts"], "references": [{ "path": "../b" }] }',
      },
    });

    expect(resolved).toEqual(STRICT_BY_DEFAULT);
  });

  it("resolves a tsconfig.json with an empty files list beside an include", async () => {
    const leaf = createRepoPath(LEAF);
    assert(leaf.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;

    const resolved = createResolvedConfig({
      file: leaf.value,
      syntaxApi,
      texts: { [LEAF]: '{ "files": [], "include": ["src"] }' },
    });

    expect(resolved).toEqual(STRICT_BY_DEFAULT);
  });
});

const COMPILE_SHAPES: readonly {
  readonly shape: string;
  readonly config: string;
  readonly current: ResolvedConfig;
  readonly floor: ResolvedConfig;
}[] = [
  {
    shape: "an include naming a file under a base",
    config: '{ "extends": "../../tsconfig.base.json", "include": ["src/index.ts"] }',
    current: UNDER_A_STRICT_BASE,
    floor: UNDER_A_STRICT_BASE,
  },
  {
    shape: "an include naming a file at the root",
    config: '{ "include": ["vite.config.ts"] }',
    current: STRICT_BY_DEFAULT,
    floor: LOOSE_BY_DEFAULT,
  },
  {
    shape: "an include naming the folder itself",
    config: '{ "include": ["."] }',
    current: STRICT_BY_DEFAULT,
    floor: LOOSE_BY_DEFAULT,
  },
  {
    shape: "a solution root extending a base",
    config:
      '{ "extends": "../../tsconfig.base.json", "files": [], "references": [{ "path": "./app" }] }',
    current: COMPILES_NOTHING,
    floor: COMPILES_NOTHING,
  },
  {
    shape: "an empty files list beside an include of a folder",
    config: '{ "files": [], "include": ["src"] }',
    current: STRICT_BY_DEFAULT,
    floor: LOOSE_BY_DEFAULT,
  },
  {
    shape: "an empty include",
    config: '{ "include": [] }',
    current: COMPILES_NOTHING,
    floor: COMPILES_NOTHING,
  },
  {
    shape: "an exclude of every file",
    config: '{ "exclude": ["**/*"] }',
    current: COMPILES_NOTHING,
    floor: COMPILES_NOTHING,
  },
  {
    shape: "a files entry naming a missing file",
    config: '{ "files": ["src/missing.ts"] }',
    current: STRICT_BY_DEFAULT,
    floor: LOOSE_BY_DEFAULT,
  },
];

describe("createTypeScriptCompilerOptionsResolution telling whether TypeScript would compile any file from a tsconfig.json", () => {
  it.each(COMPILE_SHAPES)(
    "resolves $shape as the current TypeScript line does",
    async ({ config, current }) => {
      const leaf = createRepoPath(LEAF);
      assert(leaf.outcome === "ok");
      const loaded = await loadParsePort({ peers: CURRENT_PEERS });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;

      const resolved = createResolvedConfig({
        file: leaf.value,
        syntaxApi,
        texts: {
          [LEAF]: config,
          "tsconfig.base.json": '{ "compilerOptions": { "strict": true } }',
        },
      });

      expect(resolved).toEqual(current);
    },
  );

  it.each(COMPILE_SHAPES)(
    "resolves $shape as the floor TypeScript line does",
    async ({ config, floor }) => {
      const leaf = createRepoPath(LEAF);
      assert(leaf.outcome === "ok");
      const loaded = await loadParsePort({ peers: FLOOR_PEERS });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;

      const resolved = createResolvedConfig({
        file: leaf.value,
        syntaxApi,
        texts: {
          [LEAF]: config,
          "tsconfig.base.json": '{ "compilerOptions": { "strict": true } }',
        },
      });

      expect(resolved).toEqual(floor);
    },
  );
});

const REFERENCING_TEXT =
  '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./packages/a" }] }';

describe("createTypeScriptCompilerOptionsResolution reading the configs a tsconfig.json references", () => {
  it.each([
    { line: "current", peers: CURRENT_PEERS },
    { line: "floor", peers: FLOOR_PEERS },
  ])(
    "names each reference as the $line TypeScript line resolves it, a folder reaching its tsconfig.json",
    async ({ peers }) => {
      const tsconfigPath = createRepoPath("tsconfig.json");
      assert(tsconfigPath.outcome === "ok");
      const loaded = await loadParsePort({ peers });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;
      const resolution = createTypeScriptCompilerOptionsResolution({
        syntaxApi,
        disk: textsDisk({
          root: "/repository",
          texts: {
            "tsconfig.json": REFERENCING_TEXT,
            "tsconfig.app.json": "{}",
            "packages/a/tsconfig.json": "{}",
          },
        }),
      });

      const references = resolution.readReferences({ file: tsconfigPath.value });

      expect(references).toEqual([
        { kind: "repository", file: "tsconfig.app.json" },
        { kind: "repository", file: "packages/a/tsconfig.json" },
      ]);
    },
  );

  it.each([
    { line: "current", peers: CURRENT_PEERS },
    { line: "floor", peers: FLOOR_PEERS },
  ])(
    "names each reference as a repository file under a Windows drive root on the $line TypeScript line",
    async ({ peers }) => {
      const tsconfigPath = createRepoPath("tsconfig.json");
      assert(tsconfigPath.outcome === "ok");
      const loaded = await loadParsePort({ peers });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;
      const disk = textsDisk({
        root: "H:/repository",
        texts: {
          "tsconfig.json": REFERENCING_TEXT,
          "tsconfig.app.json": "{}",
          "packages/a/tsconfig.json": "{}",
        },
      });
      const resolution = createTypeScriptCompilerOptionsResolution({ syntaxApi, disk });

      const references = resolution.readReferences({ file: tsconfigPath.value });

      expect(references).toEqual([
        { kind: "repository", file: "tsconfig.app.json" },
        { kind: "repository", file: "packages/a/tsconfig.json" },
      ]);
    },
  );

  it("tells a reference to a config that does not exist", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const resolution = createTypeScriptCompilerOptionsResolution({
      syntaxApi,
      disk: textsDisk({
        root: "/repository",
        texts: {
          "tsconfig.json": '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }',
        },
      }),
    });

    const references = resolution.readReferences({ file: tsconfigPath.value });

    expect(references).toEqual([{ kind: "missing", path: "tsconfig.app.json" }]);
  });

  it("tells a config outside the repository", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const loaded = await loadParsePort({ peers: CURRENT_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const work = textsDisk({
      root: "/work",
      texts: {
        "repository/tsconfig.json":
          '{ "files": [], "references": [{ "path": "../shared/tsconfig.json" }] }',
        "shared/tsconfig.json": "{}",
      },
    });
    const resolution = createTypeScriptCompilerOptionsResolution({
      syntaxApi,
      disk: { ...work, root: "/work/repository" },
    });

    const references = resolution.readReferences({ file: tsconfigPath.value });

    expect(references).toEqual([{ kind: "outside" }]);
  });

  it("reads no references from a tsconfig.json that lists none on the floor TypeScript line", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const loaded = await loadParsePort({ peers: FLOOR_PEERS });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const resolution = createTypeScriptCompilerOptionsResolution({
      syntaxApi,
      disk: textsDisk({
        root: "/repository",
        texts: { "tsconfig.json": '{ "compilerOptions": { "strict": true } }' },
      }),
    });

    const references = resolution.readReferences({ file: tsconfigPath.value });

    expect(references).toEqual([]);
  });
});
