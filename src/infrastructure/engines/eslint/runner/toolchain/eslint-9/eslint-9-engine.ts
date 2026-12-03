import * as typescriptParser from "@typescript-eslint/parser";
import * as eslint9 from "eslint-9";
import { builtinRules } from "eslint-9/use-at-your-own-risk";

import type { SourceCase } from "../../../../../../domain/rule-set/rule-set-types.ts";
import type { RunnerClause } from "../../../../../../domain/runner/runner-module-types.ts";
import { createDefaultModuleLoaderPort } from "../../../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../../../../node/path-port.ts";
import {
  type EslintPieceSettings,
  eslintPieceSettingsSchema,
} from "../../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import { readLegacyEslintCheckOptions } from "../../pieces/check-options.ts";
import type { LoadedEslintPlugin } from "../../pieces/eslint-plugin-schema.ts";
import { mapPiecePluginFailureToText, readPiecePlugin } from "../../pieces/piece-plugin.ts";
import { defaultEslintToolchainModules, type EslintToolchainModules } from "../eslint-toolchain.ts";
import { readInstalledReusedRules } from "../reused-rule-sources.ts";

export const ESLINT_9_VERSION = eslint9.ESLint.version;

export const eslint9ToolchainModules: EslintToolchainModules = {
  ...defaultEslintToolchainModules,
  eslint: () => Promise.resolve(eslint9),
  eslintRules: () => Promise.resolve({ rules: Object.fromEntries(builtinRules) }),
};

type ConformanceRow = {
  readonly name: string;
  readonly clause: RunnerClause;
  readonly cases: readonly SourceCase[];
};

export type CaseMismatch = {
  readonly name: string;
  readonly expectedLines: readonly number[];
  readonly flaggedLines: readonly number[];
};

const distinctSorted = (lines: readonly number[]): readonly number[] =>
  [...new Set(lines)].sort((left, right) => left - right);

const pluginUnderEslint9 = async (request: {
  readonly settings: EslintPieceSettings;
  readonly pieceRoot: string;
}): Promise<LoadedEslintPlugin> => {
  const plugin = await readPiecePlugin({
    ...request,
    path: createDefaultPathPort({}),
    modules: createDefaultModuleLoaderPort({}),
    reusedRules: await readInstalledReusedRules(eslint9ToolchainModules),
  });
  if (plugin.outcome === "failed") {
    throw new Error(mapPiecePluginFailureToText({ failure: plugin.error }));
  }
  return plugin.value;
};

const linesFlagged = async (request: {
  readonly eslint: eslint9.ESLint;
  readonly sourceCase: SourceCase;
}): Promise<readonly number[]> => {
  const [lintResult] = await request.eslint.lintText(request.sourceCase.source, {
    filePath: `${process.cwd()}/${request.sourceCase.fileName}`,
  });
  return distinctSorted(lintResult?.messages.map((message) => message.line) ?? []);
};

const compareLines = (left: readonly number[], right: readonly number[]): "same" | "different" =>
  left.length === right.length && left.every((line, index) => line === right[index])
    ? "same"
    : "different";

export const eslint9CaseMismatches = async (request: {
  readonly row: ConformanceRow;
}): Promise<readonly CaseMismatch[]> => {
  const settings = eslintPieceSettingsSchema.parse(request.row.clause.settings);
  const { pluginNamespace, rule } = settings;
  const options = readLegacyEslintCheckOptions({
    address: request.row.clause.address,
    settings,
    edition: request.row.clause.edition,
  });
  const eslint = new eslint9.ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ["**/*.{ts,tsx,mts,cts}"],
        languageOptions: { parser: typescriptParser },
        plugins: {
          [pluginNamespace]: await pluginUnderEslint9({
            settings,
            pieceRoot: request.row.clause.pieceRoot,
          }),
        },
        rules: { [`${pluginNamespace}/${rule}`]: ["error", ...options] },
      },
    ],
  });
  const outcomes = await Promise.all(
    request.row.cases.map(async (sourceCase) => ({
      name: sourceCase.name,
      expectedLines: distinctSorted(sourceCase.expectedLines),
      flaggedLines: await linesFlagged({ eslint, sourceCase }),
    })),
  );
  return outcomes.filter(
    (outcome) => compareLines(outcome.expectedLines, outcome.flaggedLines) === "different",
  );
};
