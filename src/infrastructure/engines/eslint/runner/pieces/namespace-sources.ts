export type NamespacedRule<Source> = {
  readonly namespace: string;
  readonly ruleId: string;
  readonly source: Source;
};

export type NamespaceSources<Source> = {
  readonly namespace: string;
  readonly sources: readonly Source[];
};

export const findRepeatedRule = <Source>(
  rules: readonly NamespacedRule<Source>[],
): NamespacedRule<Source> | undefined =>
  rules.find((rule, index) => rules.findIndex((other) => other.ruleId === rule.ruleId) !== index);

export const mapRulesToNamespaceSources = <Source>(request: {
  readonly rules: readonly NamespacedRule<Source>[];
  readonly mapSourceToKey: (source: Source) => string;
}): readonly NamespaceSources<Source>[] =>
  [...Map.groupBy(request.rules, ({ namespace }) => namespace)].map(([namespace, rules]) => ({
    namespace,
    sources: [
      ...Map.groupBy(
        rules.map(({ source }) => source),
        request.mapSourceToKey,
      ).values(),
    ].flatMap(([first]) => (first === undefined ? [] : [first])),
  }));
