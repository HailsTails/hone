export const createHeldRules = <Rule>(request: {
  readonly selected: Readonly<Record<string, Rule | undefined>>;
}): Readonly<Record<string, Rule>> =>
  Object.fromEntries(
    Object.entries(request.selected).flatMap(([rule, held]) =>
      held === undefined ? [] : [[rule, held]],
    ),
  );
