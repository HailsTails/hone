# A step after the first assertion

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals each order", () => {
  const first = createTotal({ lines: [2, 3] });

  expect(first).toBe(5);
  const second = createTotal({ lines: [1] });
  expect(second).toBe(1);
});
```

Bind every result before the first assertion:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals each order", () => {
  const first = createTotal({ lines: [2, 3] });
  const second = createTotal({ lines: [1] });

  expect(first).toBe(5);
  expect(second).toBe(1);
});
```
