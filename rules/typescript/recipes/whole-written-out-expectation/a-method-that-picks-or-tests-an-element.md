# A method that picks or tests an element

```ts
declare const listTasks: () => readonly { readonly id: string; readonly status: "open" | "done" }[];
expect(listTasks().find((task) => task.id === "a")).toEqual({ id: "a", status: "open" });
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
