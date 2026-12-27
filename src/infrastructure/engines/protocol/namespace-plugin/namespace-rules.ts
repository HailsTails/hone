export const createHeldRules = <Rule>(request: {
  readonly selected: Readonly<Record<string, Rule | undefined>>;
}): Readonly<Record<string, Rule>> =>
  Object.fromEntries(
    Object.entries(request.selected).flatMap(([rule, held]) =>
      held === undefined ? [] : [[rule, held]],
    ),
  );

export type RuleHolder<Rule> = {
  readonly rules?: Readonly<Record<string, Rule>> | undefined;
};

type RuleSelection<Rule> = {
  readonly plugins: readonly RuleHolder<Rule>[];
  readonly selected: Readonly<Record<string, number>>;
};

export const createChosenRules = <Rule>(
  request: RuleSelection<Rule>,
): Readonly<Record<string, Rule>> =>
  createHeldRules({
    selected: Object.fromEntries(
      Object.entries(request.selected).map(([rule, source]) => [
        rule,
        request.plugins[source]?.rules?.[rule],
      ]),
    ),
  });

const createUnchosenRules = <Rule>(request: RuleSelection<Rule>): PropertyDescriptorMap => {
  const held = request.plugins.flatMap(({ rules = {} }) =>
    Object.keys(rules).map((name) => ({ name, rules })),
  );
  const unchosen = held.filter(({ name }) => !Object.hasOwn(request.selected, name));
  return Object.fromEntries(
    [...Map.groupBy(unchosen, ({ name }) => name)].flatMap(([name, [first, ...others]]) =>
      first === undefined || others.length > 0
        ? []
        : [[name, { enumerable: true, get: () => first.rules[name] }]],
    ),
  );
};

export const createCombinedRules = <Rule>(
  request: RuleSelection<Rule>,
): Readonly<Record<string, Rule>> =>
  Object.defineProperties({ ...createChosenRules(request) }, createUnchosenRules(request));
