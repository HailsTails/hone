# A promise passed to expect

```ts
declare const save: (order: { readonly lines: readonly number[] }) => Promise<string>;
await expect(save({ lines: [] })).rejects.toThrow("an order needs lines");
```

Bind the promise, then assert how it settles. `.resolves` takes the same binding:

```ts
declare const save: (order: { readonly lines: readonly number[] }) => Promise<string>;
const saved = save({ lines: [] });

await expect(saved).rejects.toThrow("an order needs lines");
```
