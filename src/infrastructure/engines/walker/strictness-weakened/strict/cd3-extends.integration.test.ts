import { assert, describe, expect, it } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { JudgedBinding } from "../../../../../domain/runner/judged-binding.ts";
import { createDefaultEntryKindPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import type { NamedChecksRunner } from "../../../protocol/checks/checks-runner-types.ts";
import { toolchainBoundNamedChecksRunner } from "../../../protocol/toolchain/toolchain-bound-runner.ts";
import type { ToolchainLoad } from "../../../protocol/toolchain/toolchain-load.ts";
import { createWalkerRunner } from "../../runner/create-walker-runner.ts";
import type { TypeScriptParsePort } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
  typeScriptPeersNamed,
} from "../../runner/toolchain/typescript-toolchain.ts";

const DEVELOPMENT_ROOT = `${import.meta.dirname}/../../../../../..`;
const INHERITS = "packages/inherits/tsconfig.json";
const BROKEN = "packages/broken/tsconfig.json";
const LAYERED = "packages/layered/tsconfig.json";

const STRICT: CheckAddressText = "strictness-weakened#strict";
const UNCHECKED: CheckAddressText = "strictness-weakened#no-unchecked-indexed-access";
const EXACT: CheckAddressText = "strictness-weakened#exact-optional-property-types";
const OVERRIDE: CheckAddressText = "strictness-weakened#no-implicit-override";
const FALLTHROUGH: CheckAddressText = "strictness-weakened#no-fallthrough-cases-in-switch";
const PROPERTY: CheckAddressText = "strictness-weakened#no-property-access-from-index-signature";
const CATCH: CheckAddressText = "strictness-weakened#use-unknown-in-catch-variables";

const AT_FILE = { line: 1, column: 0 } as const;

const MISSING_BASE = {
  unresolved: {
    kind: "config-diagnostic",
    diagnostics: [
      {
        code: 5083,
        message: {
          kind: "parser-text",
          parser: "typescript",
          text: "Cannot read file 'configs/missing.json'.",
        },
      },
    ],
  },
} as const;

const SHARED_HITS = [
  {
    check: STRICT,
    file: BROKEN,
    anchor: AT_FILE,
    snippet: "compilerOptions.strict",
    remedy: MISSING_BASE,
  },
  {
    check: UNCHECKED,
    file: BROKEN,
    anchor: AT_FILE,
    snippet: "compilerOptions.noUncheckedIndexedAccess",
    remedy: MISSING_BASE,
  },
  {
    check: EXACT,
    file: BROKEN,
    anchor: AT_FILE,
    snippet: "compilerOptions.exactOptionalPropertyTypes",
    remedy: MISSING_BASE,
  },
  {
    check: OVERRIDE,
    file: BROKEN,
    anchor: AT_FILE,
    snippet: "compilerOptions.noImplicitOverride",
    remedy: MISSING_BASE,
  },
  {
    check: FALLTHROUGH,
    file: BROKEN,
    anchor: AT_FILE,
    snippet: "compilerOptions.noFallthroughCasesInSwitch",
    remedy: MISSING_BASE,
  },
  {
    check: PROPERTY,
    file: BROKEN,
    anchor: AT_FILE,
    snippet: "compilerOptions.noPropertyAccessFromIndexSignature",
    remedy: MISSING_BASE,
  },
  {
    check: CATCH,
    file: BROKEN,
    anchor: AT_FILE,
    snippet: "compilerOptions.useUnknownInCatchVariables",
    remedy: MISSING_BASE,
  },
] as const;

const SINGLE_BASE_ONLY = {
  unresolved: {
    kind: "config-diagnostic",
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
  },
} as const;

describe("edition 2 over a real extends chain on disk, through the shipped audit runner (the fixture repository is the assertion's subject; nothing is spawned or written)", () => {
  const path = createDefaultPathPort({});

  const install = path.resolve({ path: DEVELOPMENT_ROOT });
  const repository = path.resolve({ path: `${import.meta.dirname}/cd3-extends` });

  const createFixtureRunner = (toolchain: ToolchainLoad<TypeScriptParsePort>): NamedChecksRunner =>
    toolchainBoundNamedChecksRunner({
      fileScope: "tracked",
      projectedKinds: [],
      toolchain,
      runnerOf: (parse) =>
        createWalkerRunner({
          fileText: createDefaultFileTextPort({}),
          modules: createDefaultModuleLoaderPort({}),
          path,
          parse,
          entryKind: createDefaultEntryKindPort({}),
        }),
    });

  const createCheckBinding = (request: {
    readonly address: CheckAddressText;
    readonly installRoot: AbsolutePath;
    readonly edition: Edition;
  }): CheckBinding => ({
    address: request.address,
    ruleSet: "hone",
    engine: "walker",
    anchor: { kind: "file" },
    pieceRoot: `${request.installRoot}/src/infrastructure/engines/walker/strictness-weakened/strict`,
    settingValues: {},
    edition: request.edition,
    settings: { module: "compiler-overrides.ts" },
  });

  const createJudged = (request: {
    readonly installRoot: AbsolutePath;
    readonly edition: Edition;
    readonly files: readonly RepoPath[];
  }): readonly JudgedBinding[] => [
    { binding: createCheckBinding({ address: STRICT, ...request }), files: request.files },
    { binding: createCheckBinding({ address: UNCHECKED, ...request }), files: request.files },
    { binding: createCheckBinding({ address: EXACT, ...request }), files: request.files },
    { binding: createCheckBinding({ address: OVERRIDE, ...request }), files: request.files },
    { binding: createCheckBinding({ address: FALLTHROUGH, ...request }), files: request.files },
    { binding: createCheckBinding({ address: PROPERTY, ...request }), files: request.files },
    { binding: createCheckBinding({ address: CATCH, ...request }), files: request.files },
  ];

  const EVERY_CHECK_ON_EVERY_TSCONFIG = [
    { check: STRICT, file: INHERITS },
    { check: UNCHECKED, file: INHERITS },
    { check: EXACT, file: INHERITS },
    { check: OVERRIDE, file: INHERITS },
    { check: FALLTHROUGH, file: INHERITS },
    { check: PROPERTY, file: INHERITS },
    { check: CATCH, file: INHERITS },
    { check: STRICT, file: BROKEN },
    { check: UNCHECKED, file: BROKEN },
    { check: EXACT, file: BROKEN },
    { check: OVERRIDE, file: BROKEN },
    { check: FALLTHROUGH, file: BROKEN },
    { check: PROPERTY, file: BROKEN },
    { check: CATCH, file: BROKEN },
    { check: STRICT, file: LAYERED },
    { check: UNCHECKED, file: LAYERED },
    { check: EXACT, file: LAYERED },
    { check: OVERRIDE, file: LAYERED },
    { check: FALLTHROUGH, file: LAYERED },
    { check: PROPERTY, file: LAYERED },
    { check: CATCH, file: LAYERED },
  ] as const;

  it.each([
    {
      line: "typescript",
      version: /^6\./,
      peers: defaultTypeScriptPeers({ installRoot: DEVELOPMENT_ROOT, installForm: "source" }),
      hits: [
        ...SHARED_HITS,
        {
          check: OVERRIDE,
          file: LAYERED,
          anchor: AT_FILE,
          snippet:
            "compilerOptions.noImplicitOverride = false, inherited from configs/override-off.json",
        },
      ],
    },
    {
      line: "typescript-floor",
      version: /^4\.8\.4$/,
      peers: typeScriptPeersNamed({
        installRoot: DEVELOPMENT_ROOT,
        installForm: "source",
        packageName: "typescript-floor",
      }),
      hits: [
        ...SHARED_HITS,
        {
          check: STRICT,
          file: LAYERED,
          anchor: AT_FILE,
          snippet: "compilerOptions.strict",
          remedy: SINGLE_BASE_ONLY,
        },
        {
          check: UNCHECKED,
          file: LAYERED,
          anchor: AT_FILE,
          snippet: "compilerOptions.noUncheckedIndexedAccess",
          remedy: SINGLE_BASE_ONLY,
        },
        {
          check: EXACT,
          file: LAYERED,
          anchor: AT_FILE,
          snippet: "compilerOptions.exactOptionalPropertyTypes",
          remedy: SINGLE_BASE_ONLY,
        },
        {
          check: OVERRIDE,
          file: LAYERED,
          anchor: AT_FILE,
          snippet: "compilerOptions.noImplicitOverride",
          remedy: SINGLE_BASE_ONLY,
        },
        {
          check: FALLTHROUGH,
          file: LAYERED,
          anchor: AT_FILE,
          snippet: "compilerOptions.noFallthroughCasesInSwitch",
          remedy: SINGLE_BASE_ONLY,
        },
        {
          check: PROPERTY,
          file: LAYERED,
          anchor: AT_FILE,
          snippet: "compilerOptions.noPropertyAccessFromIndexSignature",
          remedy: SINGLE_BASE_ONLY,
        },
        {
          check: CATCH,
          file: LAYERED,
          anchor: AT_FILE,
          snippet: "compilerOptions.useUnknownInCatchVariables",
          remedy: SINGLE_BASE_ONLY,
        },
      ],
    },
  ] as const)(
    "judges each tsconfig.json by the options it resolves to on the $line line",
    async ({ line, version, peers, hits }) => {
      const inherits = createRepoPath(INHERITS);
      assert(inherits.outcome === "ok");
      const broken = createRepoPath(BROKEN);
      assert(broken.outcome === "ok");
      const layered = createRepoPath(LAYERED);
      assert(layered.outcome === "ok");
      const secondEdition = createEdition("2");
      assert(secondEdition.outcome === "ok");
      const parsing = loadParsePort({ peers });
      const loaded = await parsing;
      assert(loaded.outcome === "ok", `the ${line} line loads from the development install`);
      assert(
        version.test(loaded.value.syntaxApi.version),
        `the ${line} line runs TypeScript ${loaded.value.syntaxApi.version}`,
      );
      assert(install.outcome === "ok", "the development root resolves");
      assert(repository.outcome === "ok", "the fixture root resolves");

      const installRoot = install.value;
      const tracked = [inherits.value, broken.value, layered.value];

      const report = await createFixtureRunner(parsing).run({
        repoRoot: repository.value,
        installRoot,
        trackedPaths: tracked,
        uncheckedPaths: [],
        judged: createJudged({ installRoot, edition: secondEdition.value, files: tracked }),
        answered: [],
        declaredConfigRoots: [],
        declaredConfigLookup: undefined,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        layers: [],
        generated: [],
        fixtures: [],
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      });

      expect(report).toEqual({
        outcome: "ok",
        value: {
          hits,
          nativeExceptions: [],
          measured: EVERY_CHECK_ON_EVERY_TSCONFIG,
          inapplicable: [],
          projection: "none",
          slices: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
        },
      });
    },
  );
});
