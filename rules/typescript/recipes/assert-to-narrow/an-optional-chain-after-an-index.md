# An optional chain after an index

```ts
declare const listTasks: () => readonly { readonly id: string; readonly status: "open" | "done" }[];
expect(listTasks()[0]?.id).toBe("a");
```

Destructure the element and assert it is defined, then read it:

```ts
declare const listTasks: () => readonly { readonly id: string; readonly status: "open" | "done" }[];
const [first] = listTasks();
assert.isDefined(first);
expect(first.id).toBe("a");
```
