import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import { RELATIVE_SPECIFIER } from "../../src/domain/repository/relative-specifier.ts";
import type { ModuleImport } from "./module-imports.ts";
import type { SourceImports } from "./source-imports.ts";

export type StaticReach = {
  readonly files: readonly string[];
  readonly outside: readonly string[];
};

type ReachRequest = {
  readonly sources: ReadonlyMap<string, readonly ModuleImport[]>;
  readonly path: Pick<PathPort, "joinRepository" | "repositoryDirectoryOf">;
};

const listValueImports = (imports: readonly ModuleImport[]): readonly ModuleImport[] =>
  imports.filter(({ form }) => form === "value");

const walkReach = (
  request: ReachRequest & { readonly file: string; readonly reached: StaticReach },
): StaticReach => {
  const { file, path, reached, sources } = request;
  if (reached.files.includes(file)) {
    return reached;
  }
  const loaded = listValueImports(sources.get(file) ?? []);
  const outside = loaded
    .map(({ specifier }) => specifier)
    .filter((specifier) => !RELATIVE_SPECIFIER.test(specifier));
  return loaded
    .filter(({ specifier }) => RELATIVE_SPECIFIER.test(specifier))
    .map(({ specifier }) =>
      path.joinRepository({ segments: [path.repositoryDirectoryOf({ path: file }), specifier] }),
    )
    .reduce<StaticReach>(
      (reachedSoFar, next) => walkReach({ ...request, file: next, reached: reachedSoFar }),
      {
        files: [...reached.files, file],
        outside: [...new Set([...reached.outside, ...outside])],
      },
    );
};

export const mapEntryToStaticReach = (request: {
  readonly sources: readonly SourceImports[];
  readonly entry: string;
  readonly path: Pick<PathPort, "joinRepository" | "repositoryDirectoryOf">;
}): StaticReach =>
  walkReach({
    sources: new Map(request.sources.map(({ file, imports }) => [file, imports])),
    path: request.path,
    file: request.entry,
    reached: { files: [], outside: [] },
  });
