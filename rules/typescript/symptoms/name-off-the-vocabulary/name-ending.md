# name-ending

A callable's name whose last word is a name ending the vocabulary declares.

## Flags
Select this check on ESLint or Oxlint and project the configuration for that engine.
- Under ESLint and Oxlint, this is `no-restricted-syntax` with one selector for each of the vocabulary's name endings (`Of`, `From`, `For`, `Over`, `At`), where the ending follows a lower-case letter or digit.
- It reads callables by syntax alone, with no type information, where their names are declared: function declarations, class methods, method signatures and function-typed fields in types and interfaces, a variable or class field whose value is an arrow or a function expression, a function-valued key of an object literal bound to a variable with no annotation, `satisfies` or assertion, and a test double built by `vi.fn()` or `jest.fn()`, with or without chained `mock` calls.
- Allowed: values named for what they are (`createdAt`, `discountFor = 2`), names a term lists as not ending in its word (`createCarriedOver`, `carriedOver`), destructured bindings, parameters, types and a name that is only the ending.
- Not read: a variable that holds a function some call returned, such as `const totalOf = createTotal()`, which syntax cannot tell from a value, and the keys of a literal a type names, or one passed as an argument, returned or nested, since the name is declared elsewhere or not at all. Review holds these.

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
