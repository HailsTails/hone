# A method that computes a value

```ts
declare const idsOf: (rows: readonly { readonly id: string }[]) => readonly string[];
const rows = [{ id: "a1" }, { id: "b2" }];
expect(idsOf(rows)).toEqual(rows.map((row) => row.id));
```

Write the expected value out:

```ts
declare const idsOf: (rows: readonly { readonly id: string }[]) => readonly string[];
const ids = idsOf([{ id: "a1" }, { id: "b2" }]);

expect(ids).toEqual(["a1", "b2"]);
```
