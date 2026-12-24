# A type-only match

```ts
declare const createOrder: (request: { readonly placedAt: string }) => { readonly placedAt: string; readonly total: number };
const order = createOrder({ placedAt: "2026-12-24T10:00:00Z" });

expect(order).toEqual({ placedAt: expect.any(String), total: 0 });
```

Write the value out, from the input that supplies it:

```ts
declare const createOrder: (request: { readonly placedAt: string }) => { readonly placedAt: string; readonly total: number };
const order = createOrder({ placedAt: "2026-12-24T10:00:00Z" });

expect(order).toEqual({ placedAt: "2026-12-24T10:00:00Z", total: 0 });
```

For a function, assert the function the unit should pass on:

```ts
declare const subscribe: (request: { readonly onSaved: () => void; readonly listen: (listener: () => void) => void }) => void;
const onSaved = (): void => {};
const listen = vi.fn();
subscribe({ onSaved, listen });

expect(listen).toHaveBeenCalledWith(onSaved);
```
