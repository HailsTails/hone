# An act straight above its assertion

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };

  const total = createTotal(order);
  expect(total).toBe(5);
});
```

Put a blank line before the first assertion:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };

  const total = createTotal(order);

  expect(total).toBe(5);
});
```
