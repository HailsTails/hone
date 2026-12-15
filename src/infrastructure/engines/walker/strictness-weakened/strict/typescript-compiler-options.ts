import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import {
  createTsconfigReader,
  type Tsconfig,
  type TsconfigReader,
} from "../../runner/toolchain/typescript-config.ts";
import type {
  CompilerOptions,
  Diagnostic,
  SyntaxApi,
} from "../../runner/toolchain/typescript-parse.ts";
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

const STRICT_FAMILY: readonly StrictOption[] = ["strict", "useUnknownInCatchVariables"];

type Paths = { readonly root: string };

const WILDCARD = /[*?]/;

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

const strictFamilyStateOf = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly options: CompilerOptions;
  readonly option: StrictOption;
}): OptionState => {
  const api: object = request.syntaxApi;
  if ("getStrictOptionValue" in api && typeof api.getStrictOptionValue === "function") {
    return stateOf({ turnedOn: api.getStrictOptionValue(request.options, request.option) });
  }
  return stateOf({ turnedOn: request.options[request.option] ?? request.options.strict });
};

const effectiveValueOf = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly options: CompilerOptions;
  readonly option: StrictOption;
}): OptionState =>
  STRICT_FAMILY.includes(request.option)
    ? strictFamilyStateOf(request)
    : stateOf({ turnedOn: request.options[request.option] });

const effectiveOf = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly options: CompilerOptions;
}): Readonly<Record<StrictOption, OptionState>> => ({
  strict: effectiveValueOf({ ...request, option: "strict" }),
  noUncheckedIndexedAccess: effectiveValueOf({ ...request, option: "noUncheckedIndexedAccess" }),
  exactOptionalPropertyTypes: effectiveValueOf({
    ...request,
    option: "exactOptionalPropertyTypes",
  }),
  noImplicitOverride: effectiveValueOf({ ...request, option: "noImplicitOverride" }),
  noFallthroughCasesInSwitch: effectiveValueOf({
    ...request,
    option: "noFallthroughCasesInSwitch",
  }),
  noPropertyAccessFromIndexSignature: effectiveValueOf({
    ...request,
    option: "noPropertyAccessFromIndexSignature",
  }),
  useUnknownInCatchVariables: effectiveValueOf({
    ...request,
    option: "useUnknownInCatchVariables",
  }),
});

const createBaseConfig = (
  request: Paths & { readonly reader: TsconfigReader; readonly path: string },
): BaseConfig => ({
  file: shownPath(request),
  settings: settingsOf({ config: request.reader.readTsconfigJson({ path: request.path }) }),
});

const unresolvedDetail = (
  request: Paths & {
    readonly syntaxApi: SyntaxApi;
    readonly diagnostics: readonly Diagnostic[];
  },
): string =>
  request.diagnostics
    .map(
      (diagnostic) =>
        `TS${diagnostic.code} ${shownText({ ...request, text: request.syntaxApi.flattenDiagnosticMessageText(diagnostic.messageText, " ") })}`,
    )
    .join("; ");

const mapTsconfigToCompiledFiles = (request: { readonly tsconfig: Tsconfig }): "some" | "none" => {
  const { fileNames, wildcardFolders, listedIncludes } = request.tsconfig;
  if (fileNames.length > 0) return "some";
  if (wildcardFolders.length > 0) return "some";
  return listedIncludes.some((include) => !WILDCARD.test(include)) ? "some" : "none";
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
  if (diagnostics.length > 0)
    return { kind: "unresolved", detail: unresolvedDetail({ ...request, diagnostics }) };
  if (mapTsconfigToCompiledFiles({ tsconfig }) === "none") return { kind: "compiles-nothing" };
  return {
    kind: "resolved",
    effective: effectiveOf({ syntaxApi: request.syntaxApi, options: tsconfig.options }),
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
