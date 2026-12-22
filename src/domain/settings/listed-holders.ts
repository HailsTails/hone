import type { RepoPath } from "../repository/repo-path-types.ts";

export type ListedHolder = {
  readonly name: string;
  readonly folders: readonly RepoPath[];
  readonly reaches: readonly string[];
};

export type HolderReach = { readonly holder: string; readonly reached: string };

export type HolderFaultKinds<Fault> = {
  readonly namedTwice: (name: string) => Fault;
  readonly folderListedTwice: (folder: RepoPath) => Fault;
  readonly laterReached: (reach: HolderReach) => Fault;
  readonly reachedTwice: (reach: HolderReach) => Fault;
};

const listRepeated = <Value extends string>(values: readonly Value[]): readonly Value[] =>
  values.filter(
    (listed, position) =>
      values.indexOf(listed) === position && values.lastIndexOf(listed) !== position,
  );

const mapHolderToReachFaults = <Fault>(request: {
  readonly holder: ListedHolder;
  readonly earlier: readonly string[];
  readonly kinds: HolderFaultKinds<Fault>;
}): readonly Fault[] => {
  const { holder, earlier, kinds } = request;
  return [
    ...holder.reaches
      .filter((reached) => !earlier.includes(reached))
      .map((reached) => kinds.laterReached({ holder: holder.name, reached })),
    ...listRepeated(holder.reaches).map((reached) =>
      kinds.reachedTwice({ holder: holder.name, reached }),
    ),
  ];
};

export const mapListedHoldersToFaults = <Fault>(request: {
  readonly holders: readonly ListedHolder[];
  readonly kinds: HolderFaultKinds<Fault>;
}): readonly Fault[] => {
  const { holders, kinds } = request;
  const names = holders.map(({ name }) => name);
  return [
    ...listRepeated(names).map(kinds.namedTwice),
    ...listRepeated(holders.flatMap(({ folders }) => folders)).map(kinds.folderListedTwice),
    ...holders.flatMap((holder, index) =>
      mapHolderToReachFaults({ holder, earlier: names.slice(0, index), kinds }),
    ),
  ];
};
