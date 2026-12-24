export const TEST_CASE_NAMES: readonly string[] = ["it", "test"];

export const SUITE_NAMES: readonly string[] = ["describe", "suite"];

export const TEST_FUNCTION_NAMES: ReadonlySet<string> = new Set([
  ...TEST_CASE_NAMES,
  ...SUITE_NAMES,
]);

export const FOCUSED_BARE_NAMES: ReadonlySet<string> = new Set(
  [...TEST_FUNCTION_NAMES].map((name) => `f${name}`),
);

export const FOCUSED_MEMBERS: ReadonlySet<string> = new Set(["only"]);

export const SKIPPED_BARE_NAMES: ReadonlySet<string> = new Set(
  [...TEST_FUNCTION_NAMES].map((name) => `x${name}`),
);

export const SKIPPED_MEMBERS: ReadonlySet<string> = new Set(["skip", "fixme"]);

export const CONDITIONAL_AND_TODO_MEMBERS: ReadonlySet<string> = new Set([
  "todo",
  "skipIf",
  "runIf",
]);

const createRoots = (names: readonly string[]): ReadonlySet<string> =>
  new Set(names.flatMap((name) => [name, `f${name}`, `x${name}`]));

export const TEST_CASE_ROOTS: ReadonlySet<string> = createRoots(TEST_CASE_NAMES);

export const SUITE_ROOTS: ReadonlySet<string> = createRoots(SUITE_NAMES);
