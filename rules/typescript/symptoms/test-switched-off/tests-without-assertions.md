# tests-without-assertions

A test whose body asserts nothing, so it passes without proving anything.

## Flags

- In test files, an `it` or `test` callback, `fit` and `ftest`, `.each`, `.for`, `.concurrent`, `.sequential`, `.fails` and `.only` forms included, that reaches no call to `expect`, `assert`, `expectTypeOf` or `assertType`, or to a name in `assertionNames`.
- A call counts by the path it starts from: `expect.soft(...)`, `assert.equal(...)` and an assertion inside a callback in the test all count. A dotted name such as `ctx.check` counts only calls through that path.
- Hooks, steps, fixtures and suites, such as `test.beforeEach`, `test.step`, `test.extend` and `test.describe`, are not tests.
- Skipped and conditional tests are left alone: `.skip`, `.fixme`, `.todo`, `.skipIf`, `.runIf`, `xit`, `xtest`, an options object whose `skip` or `todo` is anything but `false`, and any test in a skipped suite or test.
- [skipped-tests](skipped-tests.md) reports `.skip`, `.fixme`, `xit`, `xtest` and skipped suites. It reports no options object at any edition, and at edition 1 neither `.todo`, `.skipIf` nor `.runIf`, so a test written with those is reported by neither check.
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
