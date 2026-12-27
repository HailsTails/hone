import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { InlineConfigPlugin } from "../native-exceptions/inline-config-rule.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import type { EnabledRuleEntry } from "./governed-rules.ts";
import type { LintedFile } from "./linted-file.ts";
import type { GovernedPlugin } from "./plugin-rule.ts";

export type GovernanceBlock = {
  readonly files: readonly string[];
  readonly plugins: Readonly<Record<string, GovernedPlugin | InlineConfigPlugin>>;
  readonly rules: Readonly<Record<string, EnabledRuleEntry>>;
};

export type EslintSurfaceOptions = {
  readonly cwd?: AbsolutePath;
  readonly overrideConfigFile?: true | string;
  readonly ignore?: false;
  readonly allowInlineConfig?: false;
  readonly overrideConfig?: GovernanceBlock;
  readonly matchedFiles?: readonly string[];
  readonly ignorePatterns?: readonly string[];
};

export type EslintSurface = {
  readonly isPathIgnored: (request: { readonly filePath: string }) => Promise<boolean>;
  readonly calculateConfigForFile: (request: { readonly filePath: string }) => Promise<unknown>;
  readonly lintFiles: (request: {
    readonly filePaths: readonly string[];
  }) => Promise<readonly LintedFile[]>;
  readonly lintText: (request: {
    readonly code: string;
    readonly filePath: string;
  }) => Promise<readonly LintedFile[]>;
  readonly findConfigFile: (request: { readonly filePath: string }) => Promise<string | undefined>;
};

export type CreateEslint = (request: { readonly options: EslintSurfaceOptions }) => EslintSurface;

export type EslintToolchain = {
  readonly eslintVersion: string;
  readonly createEslint: CreateEslint;
  readonly boundary: EslintMajorBoundary;
};
