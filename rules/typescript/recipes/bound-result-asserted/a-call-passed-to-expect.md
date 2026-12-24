# A call passed to expect

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
expect(createTotal({ lines: [2, 3] })).toBe(5);
```

Bind the result, then assert it:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
const total = createTotal({ lines: [2, 3] });

expect(total).toBe(5);
```
