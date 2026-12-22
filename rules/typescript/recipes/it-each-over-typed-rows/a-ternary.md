# A ternary

```ts
declare const discountFor: (order: { readonly quantity: number }) => number;
const quantity = 10;
expect(discountFor({ quantity })).toBe(quantity >= 10 ? 5 : 0);
```

Write one typed row per case:

```ts
declare const discountFor: (order: { readonly quantity: number }) => number;
type Row = { readonly quantity: number; readonly expected: number };
it.each<Row>([
  { quantity: 10, expected: 5 },
  { quantity: 9, expected: 0 },
])("gives $expected off an order of $quantity", ({ quantity, expected }) => {
  const discount = discountFor({ quantity });

  expect(discount).toBe(expected);
});
```
