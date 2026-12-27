import type { SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { type FollowedValue, mapValueToEarlierValues } from "./earlier-values.ts";
import type { MemberPath } from "./member-path.ts";
import { mapValueToOwnOperation, type OwnImports } from "./own-operations.ts";
import type { ValueSources } from "./value-sources.ts";

export type ReadOperations = (node: SyntaxNode) => readonly string[];

type ValueOrigin = {
  readonly own: string | undefined;
  readonly earlier: readonly FollowedValue[];
};

const VALUES_FOLLOWED_AT_MOST = 1000;

const createOriginReader = (
  request: OwnImports & { readonly sources: ValueSources },
): ((traced: FollowedValue) => ValueOrigin) => {
  const { syntaxApi, sources } = request;
  const values = new Map<SyntaxNode, Map<string, FollowedValue>>();
  const origins = new Map<FollowedValue, ValueOrigin>();

  const readKnownValue = (traced: FollowedValue): FollowedValue => {
    const valuesOfNode = values.get(traced.node) ?? new Map<string, FollowedValue>();
    values.set(traced.node, valuesOfNode);
    const members = JSON.stringify(traced.members);
    const known = valuesOfNode.get(members) ?? traced;
    valuesOfNode.set(members, known);
    return known;
  };

  return (traced) => {
    const known = origins.get(traced);
    if (known !== undefined) return known;
    const own = mapValueToOwnOperation({ ...request, traced });
    const origin: ValueOrigin = {
      own,
      earlier:
        own === undefined
          ? mapValueToEarlierValues({ syntaxApi, sources, traced }).map(readKnownValue)
          : [],
    };
    origins.set(traced, origin);
    return origin;
  };
};

type FollowedPaths = Map<SyntaxNode, readonly MemberPath[]>;

const mapValueToFollowing = (request: {
  readonly traced: FollowedValue;
  readonly followed: FollowedPaths;
}): "followed" | "unfollowed" => {
  const { node, members } = request.traced;
  const paths = request.followed.get(node) ?? [];
  return paths.some((path) => {
    const added = members.length - path.length;
    return path.every((member, position) => members[added + position] === member);
  })
    ? "followed"
    : "unfollowed";
};

export const createOperationsReader = (
  request: OwnImports & { readonly sources: ValueSources },
): ReadOperations => {
  const readOrigin = createOriginReader(request);

  const listOperations = (search: {
    readonly values: readonly FollowedValue[];
    readonly followed: FollowedPaths;
    readonly remaining: number;
  }): readonly string[] => {
    const { values, followed } = search;
    values.forEach(({ node, members }) => {
      followed.set(node, [...(followed.get(node) ?? []), members]);
    });
    const origins = values.map(readOrigin);
    const operations = origins.flatMap(({ own }) => own ?? []);
    const earlier = [...new Set(origins.flatMap((origin) => origin.earlier))].filter(
      (traced) => mapValueToFollowing({ traced, followed }) === "unfollowed",
    );
    const remaining = search.remaining - earlier.length;
    if (earlier.length === 0 || remaining <= 0) return operations;
    return [...operations, ...listOperations({ values: earlier, followed, remaining })];
  };

  return (node) =>
    listOperations({
      values: [{ node, members: [] }],
      followed: new Map(),
      remaining: VALUES_FOLLOWED_AT_MOST,
    });
};
