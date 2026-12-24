# tests-without-assertions

A test whose body asserts nothing, so it passes without proving anything.

## Flags

- In test files, an `it` or `test` callback, `fit` and `ftest`, `.each`, `.for`, `.concurrent`, `.sequential`, `.fails` and `.only` forms included, that reaches no call to `expect`, `assert`, `expectTypeOf` or `assertType`, or to a name in `assertionNames`.
- A call counts by the path it starts from: `expect.soft(...)`, `assert.equal(...)` and an assertion inside a callback in the test all count. A dotted name such as `ctx.check` counts only calls through that path.
- Hooks, steps, fixtures and suites, such as `test.beforeEach`, `test.step`, `test.extend` and `test.describe`, are not tests.
- Skipped and conditional tests are left to [skipped-tests](skipped-tests.md): `.skip`, `.fixme`, `.todo`, `.skipIf`, `.runIf`, `xit`, `xtest`, a `{ skip: true }` or `{ todo: true }` options object, and any test in a skipped suite. At edition 1, `skipped-tests` reports neither `.todo` nor `.skipIf`, so a test written with those is reported by neither check.
- Reported at the test's registration.

## Settings

```jsonc
"checkSettings": {
  "test-switched-off#tests-without-assertions": { "assertionNames": ["checkTotal", "ctx.check"] }
}
```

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
