import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { ReferenceFault } from "../../../../../domain/runner/runner-result-types.ts";
import type { ConfigReference, ReadConfigReferences } from "../toolchain/config-references.ts";

export type ConfigReach = {
  readonly rootsReaching: ReadonlyMap<RepoPath, RepoPath>;
  readonly unresolvedReferences: ReadonlyMap<RepoPath, readonly ReferenceFault[]>;
};

type Walk = ConfigReach & { readonly explored: ReadonlySet<RepoPath> };

type Graph = {
  readonly roots: ReadonlySet<RepoPath>;
  readonly checked: ReadonlySet<RepoPath>;
  readonly readReferences: ReadConfigReferences;
};

type Step = Graph & {
  readonly walk: Walk;
  readonly root: RepoPath;
  readonly config: RepoPath;
  readonly chain: readonly [RepoPath, ...RepoPath[]];
};

const EMPTY_WALK: Walk = {
  rootsReaching: new Map(),
  unresolvedReferences: new Map(),
  explored: new Set(),
};

const addUnresolvedReference = (request: {
  readonly walk: Walk;
  readonly config: RepoPath;
  readonly fault: ReferenceFault;
}): Walk => ({
  ...request.walk,
  unresolvedReferences: new Map([
    ...request.walk.unresolvedReferences,
    [
      request.config,
      [...(request.walk.unresolvedReferences.get(request.config) ?? []), request.fault],
    ],
  ]),
});

type ReferenceTarget =
  | { readonly kind: "checked"; readonly file: RepoPath }
  | { readonly kind: "unchecked" }
  | { readonly kind: "ambiguous"; readonly files: readonly [RepoPath, ...RepoPath[]] };

const findReferenceTarget = (request: {
  readonly checked: ReadonlySet<RepoPath>;
  readonly file: RepoPath;
}): ReferenceTarget => {
  if (request.checked.has(request.file)) return { kind: "checked", file: request.file };
  const folded = request.file.toLowerCase();
  const files = [...request.checked].filter((file) => file.toLowerCase() === folded);
  const [only, ...others] = files;
  if (only === undefined) return { kind: "unchecked" };
  const [second, ...rest] = others;
  return second === undefined
    ? { kind: "checked", file: only }
    : { kind: "ambiguous", files: [only, second, ...rest] };
};

const followReference = (request: Step & { readonly reference: ConfigReference }): Walk => {
  const { walk, config, chain, reference } = request;
  if (reference.kind === "missing")
    return addUnresolvedReference({
      walk,
      config,
      fault: { kind: "reference-missing", reference: reference.path },
    });
  if (reference.kind === "outside") return walk;
  const found = findReferenceTarget({ checked: request.checked, file: reference.file });
  if (found.kind === "unchecked") return walk;
  if (found.kind === "ambiguous")
    return addUnresolvedReference({
      walk,
      config,
      fault: { kind: "reference-ambiguous", reference: reference.file, matches: found.files },
    });
  const target = found.file;
  if (chain.includes(target))
    return addUnresolvedReference({
      walk,
      config,
      fault: { kind: "reference-cycle", chain: [...chain, target] },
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
  readonly readReferences: ReadConfigReferences;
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
