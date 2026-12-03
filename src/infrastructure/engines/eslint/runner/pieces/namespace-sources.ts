export type NamespacedRule<Source> = {
  readonly namespace: string;
  readonly rule: string;
  readonly source: Source;
};

export type NamespaceRule = { readonly rule: string; readonly source: number };

export type NamespaceSources<Source> = {
  readonly namespace: string;
  readonly sources: readonly Source[];
  readonly rules: readonly NamespaceRule[];
};

const compareCodeUnits = (left: string, right: string): number => {
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
};

export const findRepeatedRule = <Source>(
  rules: readonly NamespacedRule<Source>[],
): NamespacedRule<Source> | undefined =>
  rules.find(
    (rule, index) =>
      rules.findIndex((other) => other.namespace === rule.namespace && other.rule === rule.rule) !==
      index,
  );

const createNamespaceSources = <Source>(request: {
  readonly namespace: string;
  readonly rules: readonly NamespacedRule<Source>[];
  readonly mapSourceToKey: (source: Source) => string;
}): NamespaceSources<Source> => {
  const keyed = request.rules.map((rule) => ({
    ...rule,
    key: request.mapSourceToKey(rule.source),
  }));
  const sources = [...Map.groupBy(keyed, ({ key }) => key)]
    .toSorted(([left], [right]) => compareCodeUnits(left, right))
    .flatMap(([key, [first]]) => (first === undefined ? [] : [{ key, source: first.source }]));
  return {
    namespace: request.namespace,
    sources: sources.map(({ source }) => source),
    rules: keyed
      .map(({ rule, key }) => ({
        rule,
        source: sources.findIndex((source) => source.key === key),
      }))
      .toSorted((left, right) => compareCodeUnits(left.rule, right.rule)),
  };
};

export const mapRulesToNamespaceSources = <Source>(request: {
  readonly rules: readonly NamespacedRule<Source>[];
  readonly mapSourceToKey: (source: Source) => string;
}): readonly NamespaceSources<Source>[] =>
  [...Map.groupBy(request.rules, ({ namespace }) => namespace)].map(([namespace, rules]) =>
    createNamespaceSources({ namespace, rules, mapSourceToKey: request.mapSourceToKey }),
  );
