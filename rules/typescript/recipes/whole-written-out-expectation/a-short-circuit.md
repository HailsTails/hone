# A short-circuit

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
