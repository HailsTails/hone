import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import classAuthoringPlugin from "../../../protocol/plugin-rules/class-authoring.ts";
import { check } from "../../../walker/authored-class-or-this/class-keyword/class-syntax.ts";
import { createWalkerRunner } from "../../../walker/runner/create-walker-runner.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../../walker/runner/toolchain/typescript-toolchain.ts";
import { eslintPluginModuleSchema } from "../../runner/pieces/eslint-plugin-schema.ts";
import { createEslintPort } from "../../runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../runner/toolchain/reused-rule-sources.ts";

const keywordAfterNodeStartCases = [
  {
    name: "decorator on the line before the class keyword",
    fileName: "decorated.ts",
    source: "@sealed\nclass Alpha {}\n",
    expectedLines: [2],
  },
  {
    name: "decorated class expression",
    fileName: "decorated-expression.ts",
    source: "export const Gamma = @sealed\nclass {};\n",
    expectedLines: [2],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("the class keyword check anchors at the class keyword's line in both the audit and the ESLint piece", () => {
  it.each(keywordAfterNodeStartCases)(
    "the audit flags the class keyword's line for the case $name",
    async ({ fileName, ...sourceCase }) => {
      const path = createRepoPath(fileName);
      assert(path.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const loadedParsePort = await loadParsePort({
        peers: defaultTypeScriptPeers({
          installRoot: `${import.meta.dirname}/../../../../..`,
          installForm: "source",
        }),
      });
      assert(loadedParsePort.outcome === "ok");
      const walkerRunner = createWalkerRunner({
        fileText: {
          read: () => ({
            outcome: "failed",
            error: {
              kind: "unreadable",
              path: "/install/unused.ts",
              detail: { kind: "parser-text", parser: "node", text: "not used" },
            },
          }),
          exists: () => "absent",
          write: () => ({ outcome: "ok", value: undefined }),
        },
        modules: { load: () => Promise.resolve({ outcome: "ok", value: { check } }) },
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/install" }),
        parse: loadedParsePort.value,
        entryKind: { kindOf: () => "absent" },
      });

      const anchored = {
        typescriptVersion: loadedParsePort.value.syntaxApi.version,
        audit: await walkerRunner.conform({
          bindings: [
            {
              address: "authored-class-or-this#class-keyword",
              ruleSet: "hone",
              engine: "walker",
              anchor: { kind: "keyword", keyword: "class" },
              pieceRoot: "/install/authored-class-or-this/class-keyword",
              settingValues: {},
              edition: firstEdition.value,
              settings: { module: "class-syntax.ts" },
            },
          ],
          cases: [{ ...sourceCase, fileName: path.value }],
        }),
      };

      expect(anchored).toEqual({
        typescriptVersion: expect.stringMatching(/^6\./),
        audit: {
          outcome: "ok",
          value: [
            {
              check: "authored-class-or-this#class-keyword",
              caseName: sourceCase.name,
              flaggedLines: sourceCase.expectedLines,
            },
          ],
        },
      });
    },
  );

  it.each(keywordAfterNodeStartCases)(
    "the ESLint piece flags the class keyword's line for the case $name",
    async ({ fileName, ...sourceCase }) => {
      const path = createRepoPath(fileName);
      assert(path.outcome === "ok");
      const peers = defaultEslintToolchainPeers({
        installRoot: `${import.meta.dirname}/../../../../..`,
        installForm: "source",
      });
      const loadedToolchain = await loadEslintToolchain({ peers });
      assert(loadedToolchain.outcome === "ok");
      const eslint = createEslintPort({
        toolchain: loadedToolchain.value,
        reusedRuleSources: createReusedRuleSourcesPort(peers),
      });

      const anchored = {
        eslintVersion: loadedToolchain.value.eslintVersion,
        eslint: await eslint.lintSourceCases({
          cwd: absolutePathSchema.parse(import.meta.dirname),
          plugin: eslintPluginModuleSchema.parse({ default: classAuthoringPlugin }).default,
          pluginNamespace: "hone",
          rule: "no-class-authoring",
          options: [],
          cases: [{ ...sourceCase, fileName: path.value }],
        }),
      };

      expect(anchored).toEqual({
        eslintVersion: expect.stringMatching(/^10\./),
        eslint: {
          outcome: "ok",
          value: [{ caseName: sourceCase.name, flaggedLines: sourceCase.expectedLines }],
        },
      });
    },
  );
});
