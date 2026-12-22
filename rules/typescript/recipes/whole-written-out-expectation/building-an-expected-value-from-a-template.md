# Building an expected value from a template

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
