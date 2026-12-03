import type typescript from "typescript";

import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { SyntaxApi } from "../toolchain/typescript-parse.ts";
import type { WalkerDisk } from "./walker-piece.ts";

export type ConfigReference =
  | { readonly kind: "repository"; readonly file: RepoPath }
  | { readonly kind: "outside" }
  | { readonly kind: "missing"; readonly path: string };

export type ReadConfigReferences = (request: {
  readonly file: RepoPath;
}) => readonly ConfigReference[];

export const mapProjectReferencesToConfigReferences = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
  readonly references: readonly typescript.ProjectReference[];
}): readonly ConfigReference[] =>
  request.references.map((reference) => {
    const path = request.syntaxApi.resolveProjectReferencePath(reference);
    const inside = `${request.disk.root}/`;
    const shown = path.startsWith(inside) ? path.slice(inside.length) : path;
    if (request.disk.kindAt({ path }) !== "file") return { kind: "missing", path: shown };
    const file = repoPathSchema.safeParse(shown);
    return file.success ? { kind: "repository", file: file.data } : { kind: "outside" };
  });
