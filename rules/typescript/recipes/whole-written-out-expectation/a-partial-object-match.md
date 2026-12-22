# A partial object match

```ts
declare const createOrder: (lines: readonly number[]) => { readonly total: number; readonly lines: readonly number[] };
const order = createOrder([2, 3]);

expect(order).toMatchObject({ total: 5 });
```

Assert the whole value:

```ts
declare const createOrder: (lines: readonly number[]) => { readonly total: number; readonly lines: readonly number[] };
const order = createOrder([2, 3]);

expect(order).toEqual({ total: 5, lines: [2, 3] });
```
