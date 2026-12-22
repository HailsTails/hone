# A switch

```ts
declare const labelFor: (basket: { readonly count: number }) => string;
const basket = { count: 1 } as const;
switch (basket.count) {
  case 1:
    expect(labelFor(basket)).toBe("1 item");
}
```

Write one typed row per case:

```ts
declare const labelFor: (basket: { readonly count: number }) => string;
type Row = { readonly count: number; readonly expected: string };
it.each<Row>([
  { count: 1, expected: "1 item" },
  { count: 2, expected: "2 items" },
])("labels a basket of $count", ({ count, expected }) => {
  const label = labelFor({ count });

  expect(label).toBe(expected);
});
```
