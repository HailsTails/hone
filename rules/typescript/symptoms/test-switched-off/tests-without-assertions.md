# tests-without-assertions

A test whose body asserts nothing, so it passes without proving anything.

## Flags

- In test files, an `it`, `test` or `fit` callback, `.each` forms included, that reaches no call to `expect`, `assert`, `expectTypeOf` or `assertType`, or to a name in `assertionNames`.
- A call counts by the name it starts from, so `expect.soft(...)`, `assert.equal(...)` and an assertion inside a callback in the test all count.
- Skipped tests, `.todo` and tests in a skipped suite are left to [skipped-tests](skipped-tests.md).
- Reported at the test's registration.

## Example

```ts
it("totals an order", () => {
  const total = sumOrder([2, 3]);

  console.log(total);
});
```

## Fix

```ts
it("totals an order", () => {
  const total = sumOrder([2, 3]);

  expect(total).toBe(5);
});
```
Assert the result the test exists to prove.
