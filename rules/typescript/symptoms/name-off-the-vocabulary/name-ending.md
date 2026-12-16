# name-ending

A function or variable name whose last word is a name ending the vocabulary declares.

## Flags
Needs ESLint adopted through the projection.
- Under ESLint and Oxlint, this is typescript-eslint's `naming-convention`, given a pattern built from the vocabulary's name endings.
- Function and variable names whose last word is a declared ending (`Of`, `From`, `For`, `Over`, `At`) after a lower-case letter or digit.
- Allowed: names a term lists as not ending in its word (`CarriedOver`), destructured bindings, which take their property's name, properties, parameters, types and a name that is only the ending.

## Example
```ts
export function totalOf(prices: readonly number[]): number {
  return prices.length;
}
```

## Fix
```ts
export function createTotal(prices: readonly number[]): number {
  return prices.length;
}
```
Name the function for what it does, with a plain verb.
