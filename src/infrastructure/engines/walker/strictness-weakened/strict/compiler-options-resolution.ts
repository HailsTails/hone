import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { ConfigDiagnostic } from "../../../../../domain/runner/runner-result-types.ts";
import type { WalkerDisk } from "../../runner/pieces/walker-piece.ts";
import type { ReadConfigReferences } from "../../runner/toolchain/config-references.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";

export type StrictOption =
  | "strict"
  | "noUncheckedIndexedAccess"
  | "exactOptionalPropertyTypes"
  | "noImplicitOverride"
  | "noFallthroughCasesInSwitch"
  | "noPropertyAccessFromIndexSignature"
  | "useUnknownInCatchVariables";

export type OptionState = "on" | "off";

export type OptionSetting = OptionState | "unset";

export type OptionSettings = Readonly<Record<StrictOption, OptionSetting>>;

export type BaseConfig = { readonly file: string; readonly settings: OptionSettings };

export type ResolvedConfig =
  | {
      readonly kind: "resolved";
      readonly effective: Readonly<Record<StrictOption, OptionState>>;
      readonly bases: readonly BaseConfig[];
    }
  | {
      readonly kind: "unresolved";
      readonly diagnostics: readonly [ConfigDiagnostic, ...ConfigDiagnostic[]];
    }
  | { readonly kind: "compiles-nothing" };

export type CompilerOptionsResolution = {
  readonly resolve: (request: { readonly file: RepoPath }) => ResolvedConfig;
  readonly readReferences: ReadConfigReferences;
};

export type CompilerOptionsResolutionOf = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
}) => CompilerOptionsResolution;
