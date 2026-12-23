import type { RepoPath } from "../../../src/domain/repository/repo-path-types.ts";

export type ConfigFile = { readonly file: RepoPath; readonly text: string };

export type ConfigFiles = readonly [ConfigFile, ...ConfigFile[]];

export type PageBlock =
  | { readonly kind: "typescript"; readonly source: string }
  | { readonly kind: "configs"; readonly files: ConfigFiles };

export type LocatedBlock = {
  readonly recipe: string;
  readonly example: string;
  readonly position: number;
};

export type ExampleBlock = LocatedBlock & { readonly source: string };

export type ConfigBlock = LocatedBlock & { readonly files: ConfigFiles };
