# An optional chain on a mock result

```ts
declare const pricing: { readonly priceOf: (amount: number) => number };
declare const settle: (order: { readonly amount: number; readonly priceOf: (amount: number) => number }) => number;
const priceOf = vi.spyOn(pricing, "priceOf");
settle({ amount: 2, priceOf: pricing.priceOf });
expect(priceOf.mock.results[0]?.value).toBe(4);
```

Write out what the collaborator gives back, then check what the unit returns and the call it makes:

```ts
declare const settle: (order: { readonly amount: number; readonly priceOf: (amount: number) => number }) => number;
const priceOf = vi.fn<(amount: number) => number>().mockReturnValue(4);
const total = settle({ amount: 2, priceOf });

expect(total).toBe(4);
expect(priceOf).toHaveBeenCalledWith(2);
```
