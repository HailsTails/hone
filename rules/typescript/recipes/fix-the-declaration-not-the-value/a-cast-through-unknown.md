# A cast through unknown

```ts
declare const readOrder: (id: string) => { readonly id: string };
const order = readOrder("o-1") as unknown as { readonly id: string; readonly total: number };

expect(order).toEqual({ id: "o-1", total: 12 });
```

Declare what the function gives back, so the checker proves the type:

```ts
declare const readOrder: (id: string) => { readonly id: string; readonly total: number };
const order = readOrder("o-1");

expect(order).toEqual({ id: "o-1", total: 12 });
```
