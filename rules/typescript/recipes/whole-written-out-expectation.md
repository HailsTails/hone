# Whole written-out expectation

- **Method:** Assert the whole returned value with `toEqual` against a written-out literal. Read list items by bare index after an assert, never with `find`.
- **You can tell because:** The expected value is a literal in the test.
- **Industry name:** Literal Value (Meszaros).

## Examples

### Branching with if
```ts
declare const parse: (text: string) => { readonly outcome: "ok"; readonly value: string } | { readonly outcome: "failed" };
const parsed = parse("a");
if (parsed.outcome === "ok") {
  expect(parsed.value).toBe("a");
}
```

Compare the whole result:

```ts
declare const parse: (text: string) => { readonly outcome: "ok"; readonly value: string } | { readonly outcome: "failed" };
const parsed = parse("a");

expect(parsed).toEqual({ outcome: "ok", value: "a" });
```

### A short-circuit
```ts
declare const assign: (task: { readonly id: string; readonly owner?: string }) => { readonly id: string; readonly owner: string };
const task: { readonly id: string; readonly owner?: string } = { id: "a" };
expect(assign(task)).toEqual({ id: "a", owner: task.owner ?? "none" });
```

Write the expected value out:

```ts
declare const assign: (task: { readonly id: string; readonly owner?: string }) => { readonly id: string; readonly owner: string };
const assigned = assign({ id: "a" });

expect(assigned).toEqual({ id: "a", owner: "none" });
```

### An optional chain after an index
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

### A method that picks or tests an element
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

### A method that computes a value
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

### A method that mutates
```ts
declare const namesOf: (team: string) => readonly string[];
const expected = ["Ada"];
expected.push("Grace");
expect(namesOf("core")).toEqual(expected);
```

Write the finished array out:

```ts
declare const namesOf: (team: string) => readonly string[];
const names = namesOf("core");

expect(names).toEqual(["Ada", "Grace"]);
```

### Merging objects
```ts
declare const requestFor: (task: { readonly body: string }) => { readonly method: "POST"; readonly path: string; readonly body: string };
const base = { method: "POST", path: "/tasks" } as const;
expect(requestFor({ body: "a" })).toEqual(Object.assign({}, base, { body: "a" }));
```

Write the whole object out:

```ts
declare const requestFor: (task: { readonly body: string }) => { readonly method: "POST"; readonly path: string; readonly body: string };
const request = requestFor({ body: "a" });

expect(request).toEqual({ method: "POST", path: "/tasks", body: "a" });
```

### Building an object from entries
```ts
declare const countsOf: (words: readonly string[]) => Readonly<Record<string, number>>;
expect(countsOf(["a"])).toEqual(Object.fromEntries([["a", 1]]));
```

Write the object out:

```ts
declare const countsOf: (words: readonly string[]) => Readonly<Record<string, number>>;
const counts = countsOf(["a"]);

expect(counts).toEqual({ a: 1 });
```

### Building an array from a length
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

### A Math call
```ts
declare const roundedOf: (amount: number) => number;
expect(roundedOf(2.5)).toBe(Math.round(2.5));
```

Write the number out:

```ts
declare const roundedOf: (amount: number) => number;
const rounded = roundedOf(2.5);

expect(rounded).toEqual(3);
```

### Serialising or parsing JSON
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

### Building an expected value from a template
```ts
declare const MARKER: string;
declare const lineFor: (count: number) => string;
const line = lineFor(2);
expect(line).toBe(`${MARKER} 2`);
```

Write the expected text out:

```ts
declare const lineFor: (count: number) => string;
const line = lineFor(2);
expect(line).toBe("TODO 2");
```

### A partial object match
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
