import { assert, describe, expect, it } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../../../domain/repository/vendored-changes.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createWalkerRunner } from "../../runner/create-walker-runner.ts";
import type { TypeScriptParsePort } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./class-syntax.ts";

const parsing = loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});
const CLASS_ON_LINE_THREE = "const a = 1;\n\n  class Alpha {}\n";
const ADDRESS: CheckAddressText = "authored-class-or-this#class-keyword";

const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "keyword", keyword: "class" },
  pieceRoot: "/install/infrastructure/engines/walker/authored-class-or-this/class-keyword",
  settingValues: {},
  settings: { module: "class-syntax.ts" },
} satisfies Omit<CheckBinding, "edition">;

const sourceOnLineThree: FileTextPort = {
  read: () => ({ outcome: "ok", value: CLASS_ON_LINE_THREE }),
  exists: () => "present",
  write: () => ({ outcome: "ok", value: undefined }),
};

const loadingThisPiece: ModuleLoaderPort = {
  load: () => Promise.resolve({ outcome: "ok", value: { check } }),
};

const createFixtureRunner = (parse: TypeScriptParsePort) =>
  createWalkerRunner({
    fileText: sourceOnLineThree,
    modules: loadingThisPiece,
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    parse,
    entryKind: { kindOf: () => "absent" },
  });

describe("class-syntax walker check over TypeScript's own parse", () => {
  it.each([
    { name: "a nested node_modules folder", fileName: "src/node_modules/lib/a.ts" },
    { name: "a dist folder", fileName: "dist/a.ts" },
    { name: "a root vendor folder", fileName: "vendor/a.ts" },
  ])("flags nothing in $name, a generated folder the walker skips", async ({ name, fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await parsing;
    assert(loaded.outcome === "ok", "TypeScript loads from the development install");

    const conformed = await createFixtureRunner(loaded.value).conform({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      cases: [
        {
          name,
          fileName: repoPathSchema.parse(fileName),
          source: "export class Generated {}\n",
          expectedLines: [],
        },
      ],
    });

    expect(conformed).toEqual({
      outcome: "ok",
      value: [{ check: BINDING.address, caseName: name, flaggedLines: [] }],
    });
  });

  it("anchors a class on line 3 at its class keyword, as the fake-port runner test does", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const srcAlpha = createRepoPath("src/alpha.ts");
    assert(srcAlpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await parsing;
    assert(loaded.outcome === "ok", "TypeScript loads from the development install");
    assert(
      /^6\./.test(loaded.value.syntaxApi.version),
      `the typescript line runs TypeScript ${loaded.value.syntaxApi.version}`,
    );

    const measured = await createFixtureRunner(loaded.value).run({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      files: [srcAlpha.value],
      trackedPaths: [srcAlpha.value],
      uncheckedPaths: [],
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
    });

    expect(measured).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [
          {
            check: ADDRESS,
            file: "src/alpha.ts",
            anchor: { line: 3, column: 2 },
            snippet: "class Alpha {}",
          },
        ],
        nativeExceptions: [],
        measured: [{ check: ADDRESS, file: "src/alpha.ts" }],
        inapplicable: [],
      },
    });
  });
});
