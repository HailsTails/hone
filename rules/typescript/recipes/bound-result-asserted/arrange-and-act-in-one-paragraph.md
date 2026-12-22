# Arrange and act in one paragraph

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };
  const total = createTotal(order);

  expect(total).toBe(5);
});
```

Put a blank line between the input and the act:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };

  const total = createTotal(order);

  expect(total).toBe(5);
});
```
