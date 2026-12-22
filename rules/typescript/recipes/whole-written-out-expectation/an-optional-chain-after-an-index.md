# An optional chain after an index

```ts
declare const listTasks: () => readonly { readonly id: string; readonly status: "open" | "done" }[];
expect(listTasks()[0]?.id).toBe("a");
```

Assert the whole array:

```ts
declare const listTasks: () => readonly { readonly id: string; readonly status: "open" | "done" }[];
const tasks = listTasks();

expect(tasks).toEqual([
  { id: "a", status: "open" },
  { id: "b", status: "done" },
]);
```

Or read the element by bare index after an assert:

```ts
declare const listTasks: () => readonly { readonly id: string; readonly status: "open" | "done" }[];
const tasks = listTasks();
assert.isDefined(tasks[0]);
expect(tasks[0]).toEqual({ id: "a", status: "open" });
```
