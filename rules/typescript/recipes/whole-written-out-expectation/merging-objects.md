# Merging objects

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
