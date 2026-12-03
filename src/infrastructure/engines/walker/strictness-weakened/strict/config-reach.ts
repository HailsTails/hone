import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { CompilerOptionsResolution, ConfigReference } from "./compiler-options-resolution.ts";

export type ConfigReach = {
  readonly rootsReaching: ReadonlyMap<RepoPath, RepoPath>;
  readonly unresolvedReferences: ReadonlyMap<RepoPath, readonly string[]>;
};

type Walk = ConfigReach & { readonly explored: ReadonlySet<RepoPath> };

type Graph = {
  readonly roots: ReadonlySet<RepoPath>;
  readonly checked: ReadonlySet<RepoPath>;
  readonly readReferences: CompilerOptionsResolution["readReferences"];
};

type Step = Graph & {
  readonly walk: Walk;
  readonly root: RepoPath;
  readonly config: RepoPath;
  readonly chain: readonly RepoPath[];
};

const EMPTY_WALK: Walk = {
  rootsReaching: new Map(),
  unresolvedReferences: new Map(),
  explored: new Set(),
};

const addUnresolvedReference = (request: {
  readonly walk: Walk;
  readonly config: RepoPath;
  readonly detail: string;
}): Walk => ({
  ...request.walk,
  unresolvedReferences: new Map([
    ...request.walk.unresolvedReferences,
    [
      request.config,
      [...(request.walk.unresolvedReferences.get(request.config) ?? []), request.detail],
    ],
  ]),
});

const followReference = (request: Step & { readonly reference: ConfigReference }): Walk => {
  const { walk, config, chain, reference } = request;
  if (reference.kind === "missing")
    return addUnresolvedReference({
      walk,
      config,
      detail: `reference ${reference.path} is missing`,
    });
  if (reference.kind === "outside" || !request.checked.has(reference.file)) return walk;
  const target = reference.file;
  if (chain.includes(target))
    return addUnresolvedReference({
      walk,
      config,
      detail: `reference ${target} forms a cycle: ${[...chain, target].join(", ")}`,
    });
  if (walk.explored.has(target)) return walk;
  const reached: Walk = request.roots.has(target)
    ? walk
    : { ...walk, rootsReaching: new Map([...walk.rootsReaching, [target, request.root]]) };
  return exploreConfig({ ...request, walk: reached, config: target, chain: [...chain, target] });
};

const exploreConfig = (request: Step): Walk =>
  request
    .readReferences({ file: request.config })
    .reduce<Walk>((walk, reference) => followReference({ ...request, walk, reference }), {
      ...request.walk,
      explored: new Set([...request.walk.explored, request.config]),
    });

export const createConfigReach = (request: {
  readonly roots: readonly RepoPath[];
  readonly checked: readonly RepoPath[];
  readonly readReferences: CompilerOptionsResolution["readReferences"];
}): ConfigReach => {
  const graph: Graph = {
    roots: new Set(request.roots),
    checked: new Set(request.checked),
    readReferences: request.readReferences,
  };
  const { rootsReaching, unresolvedReferences } = request.roots.reduce<Walk>(
    (walk, root) =>
      walk.explored.has(root)
        ? walk
        : exploreConfig({ ...graph, walk, root, config: root, chain: [root] }),
    EMPTY_WALK,
  );
  return { rootsReaching, unresolvedReferences };
};
