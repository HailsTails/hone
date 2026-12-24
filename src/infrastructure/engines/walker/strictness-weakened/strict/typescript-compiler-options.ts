import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { ConfigDiagnostic } from "../../../../../domain/runner/runner-result-types.ts";
import { GLOB_WILDCARD } from "../../../../../domain/settings/generated.ts";
import {
  createTsconfigReader,
  type Tsconfig,
  type TsconfigReader,
} from "../../runner/toolchain/typescript-config.ts";
import type { Diagnostic, SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import type {
  BaseConfig,
  CompilerOptionsResolutionOf,
  OptionSetting,
  OptionSettings,
  OptionState,
  ResolvedConfig,
  StrictOption,
} from "./compiler-options-resolution.ts";

const FILE_LIST_DIAGNOSTICS: readonly number[] = [18002, 18003];

type Paths = { readonly root: string };

const shownPath = (request: Paths & { readonly path: string }): string =>
  request.path.startsWith(`${request.root}/`)
    ? request.path.slice(request.root.length + 1)
    : request.path;

const shownText = (request: Paths & { readonly text: string }): string =>
  request.text.split(`${request.root}/`).join("");

const stateOf = (request: { readonly turnedOn: unknown }): OptionState =>
  request.turnedOn === true ? "on" : "off";

const settingOf = (request: {
  readonly compilerOptions: object;
  readonly option: StrictOption;
}): OptionSetting => {
  const setting: unknown = Object.entries(request.compilerOptions).find(
    ([key]) => key === request.option,
  )?.[1];
  return typeof setting === "boolean" ? stateOf({ turnedOn: setting }) : "unset";
};

const settingsOf = (request: { readonly config: unknown }): OptionSettings => {
  const config = request.config;
  const compilerOptions =
    typeof config === "object" && config !== null && "compilerOptions" in config
      ? config.compilerOptions
      : undefined;
  const options =
    typeof compilerOptions === "object" && compilerOptions !== null ? compilerOptions : {};
  return {
    strict: settingOf({ compilerOptions: options, option: "strict" }),
    noUncheckedIndexedAccess: settingOf({
      compilerOptions: options,
      option: "noUncheckedIndexedAccess",
    }),
    exactOptionalPropertyTypes: settingOf({
      compilerOptions: options,
      option: "exactOptionalPropertyTypes",
    }),
    noImplicitOverride: settingOf({ compilerOptions: options, option: "noImplicitOverride" }),
    noFallthroughCasesInSwitch: settingOf({
      compilerOptions: options,
      option: "noFallthroughCasesInSwitch",
    }),
    noPropertyAccessFromIndexSignature: settingOf({
      compilerOptions: options,
      option: "noPropertyAccessFromIndexSignature",
    }),
    useUnknownInCatchVariables: settingOf({
      compilerOptions: options,
      option: "useUnknownInCatchVariables",
    }),
  };
};

const effectiveOf = ({
  options,
  strictFamily,
}: Tsconfig): Readonly<Record<StrictOption, OptionState>> => ({
  strict: strictFamily.strict,
  noUncheckedIndexedAccess: stateOf({ turnedOn: options.noUncheckedIndexedAccess }),
  exactOptionalPropertyTypes: stateOf({ turnedOn: options.exactOptionalPropertyTypes }),
  noImplicitOverride: stateOf({ turnedOn: options.noImplicitOverride }),
  noFallthroughCasesInSwitch: stateOf({ turnedOn: options.noFallthroughCasesInSwitch }),
  noPropertyAccessFromIndexSignature: stateOf({
    turnedOn: options.noPropertyAccessFromIndexSignature,
  }),
  useUnknownInCatchVariables: strictFamily.useUnknownInCatchVariables,
});

const createBaseConfig = (
  request: Paths & { readonly reader: TsconfigReader; readonly path: string },
): BaseConfig => ({
  file: shownPath(request),
  settings: settingsOf({ config: request.reader.readTsconfigJson({ path: request.path }) }),
});

const mapDiagnosticToConfigDiagnostic = (
  request: Paths & { readonly syntaxApi: SyntaxApi; readonly diagnostic: Diagnostic },
): ConfigDiagnostic => ({
  code: request.diagnostic.code,
  message: {
    kind: "parser-text",
    parser: "typescript",
    text: shownText({
      ...request,
      text: request.syntaxApi.flattenDiagnosticMessageText(request.diagnostic.messageText, " "),
    }),
  },
});

const mapTsconfigToCompiledFiles = (request: { readonly tsconfig: Tsconfig }): "some" | "none" => {
  const { fileNames, wildcardFolders, listedIncludes } = request.tsconfig;
  if (fileNames.length > 0) return "some";
  if (wildcardFolders.length > 0) return "some";
  return listedIncludes.some((include) => !GLOB_WILDCARD.test(include)) ? "some" : "none";
};

const mapTsconfigToResolvedConfig = (
  request: Paths & {
    readonly syntaxApi: SyntaxApi;
    readonly reader: TsconfigReader;
    readonly file: RepoPath;
  },
): ResolvedConfig => {
  const tsconfig = request.reader.readTsconfig({ config: request.file, listing: "recorded" });
  const diagnostics = tsconfig.errors.filter(
    (diagnostic) => !FILE_LIST_DIAGNOSTICS.includes(diagnostic.code),
  );
  const [first, ...rest] = diagnostics;
  if (first !== undefined)
    return {
      kind: "unresolved",
      diagnostics: [
        mapDiagnosticToConfigDiagnostic({ ...request, diagnostic: first }),
        ...rest.map((diagnostic) => mapDiagnosticToConfigDiagnostic({ ...request, diagnostic })),
      ],
    };
  if (mapTsconfigToCompiledFiles({ tsconfig }) === "none") return { kind: "compiles-nothing" };
  return {
    kind: "resolved",
    effective: effectiveOf(tsconfig),
    bases: tsconfig.bases.map((path) => createBaseConfig({ ...request, path })),
  };
};

export const createTypeScriptCompilerOptionsResolution: CompilerOptionsResolutionOf = ({
  syntaxApi,
  disk,
}) => {
  const root = disk.root;
  return {
    resolve: ({ file }) => {
      const reader = createTsconfigReader({ syntaxApi, disk });
      return mapTsconfigToResolvedConfig({ syntaxApi, reader, root, file });
    },
    readReferences: ({ file }) => {
      const reader = createTsconfigReader({ syntaxApi, disk });
      return reader.readTsconfig({ config: file, listing: "recorded" }).references;
    },
  };
};
