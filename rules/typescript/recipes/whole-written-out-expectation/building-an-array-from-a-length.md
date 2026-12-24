# Building an array from a length

```ts
declare const pageOf: (rows: readonly { readonly id: number }[]) => readonly { readonly id: number }[];
expect(pageOf(Array.from({ length: 3 }, (_, index) => ({ id: index })))).toHaveLength(3);
```

Write the array out, and assert the whole array that comes back:

```ts
declare const pageOf: (rows: readonly { readonly id: number }[]) => readonly { readonly id: number }[];
const page = pageOf([{ id: 0 }, { id: 1 }, { id: 2 }]);

expect(page).toEqual([{ id: 0 }, { id: 1 }, { id: 2 }]);
```
