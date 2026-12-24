# nested-ternary

A ternary written as a branch of another ternary.

## Flags

Select this check on ESLint or Oxlint and project the configuration for that engine.

- Both engines use `no-nested-ternary` with default options.
- It flags a ternary whose `?` or `:` branch is itself a ternary, however short the function.
- Oxlint also flags a branch ternary wrapped in `as`, `satisfies` or `!`; ESLint does not.
- Reported at each ternary that has a ternary as a branch, so a chain three deep gives two findings.

## Example

```ts
const label = (count: number) => (count === 0 ? "none" : count === 1 ? "one" : "many");
```

## Fix

```ts
const label = (count: number) => {
  if (count === 0) {
    return "none";
  }
  return count === 1 ? "one" : "many";
};
```
Answer one question at a time with guard clauses, so each branch reads on its own.
