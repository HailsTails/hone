# Serialising or parsing JSON

```ts
declare const render: (row: { readonly id: string }) => string;
expect(JSON.parse(render({ id: "a" }))).toEqual({ id: "a" });
```

Assert the object the unit gives back, written out:

```ts
declare const rowOf: (row: { readonly id: string }) => { readonly id: string };
const row = rowOf({ id: "a" });

expect(row).toEqual({ id: "a" });
```
