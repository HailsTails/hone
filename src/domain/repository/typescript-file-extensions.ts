import type { RepoPath } from "./repo-path-types.ts";

export const TYPESCRIPT_EXTENSIONS = ["ts", "tsx", "mts", "cts"] as const;

type TypeScriptExtension = (typeof TYPESCRIPT_EXTENSIONS)[number];

export const TEST_EXTENSIONS = ["ts", "tsx"] as const satisfies readonly TypeScriptExtension[];

export const DECLARATION_EXTENSIONS = [
  "ts",
  "mts",
  "cts",
] as const satisfies readonly TypeScriptExtension[];

const mapExtensionsToAlternatives = (extensions: readonly string[]): string =>
  `(?:${extensions.join("|")})`;

const TYPESCRIPT_FILE = new RegExp(
  `\\.${mapExtensionsToAlternatives(TYPESCRIPT_EXTENSIONS)}$`,
  "u",
);

const DECLARATION_FILE = new RegExp(
  `\\.d\\.${mapExtensionsToAlternatives(DECLARATION_EXTENSIONS)}$`,
  "u",
);

const TEST_EXTENSION = new RegExp(`\\.${mapExtensionsToAlternatives(TEST_EXTENSIONS)}$`, "u");

export const isTypeScriptFile = (file: string): file is `${string}.${TypeScriptExtension}` =>
  TYPESCRIPT_FILE.test(file);

export const isTypeScriptDeclarationFile = (
  file: string,
): file is `${string}.d.${(typeof DECLARATION_EXTENSIONS)[number]}` => DECLARATION_FILE.test(file);

export const hasTypeScriptTestExtension = (
  file: string,
): file is `${string}.${(typeof TEST_EXTENSIONS)[number]}` => TEST_EXTENSION.test(file);

export const typescriptFilesOf = (request: {
  readonly tracked: readonly RepoPath[];
}): readonly RepoPath[] => request.tracked.filter(isTypeScriptFile);
