# A module constant one test reads

```ts
declare const total: (lines: readonly number[]) => number;
const LINES = [2, 3];

it("totals the lines", () => {
  const sum = total(LINES);

  expect(sum).toBe(5);
});
```

Write the value in the test:

```ts
declare const total: (lines: readonly number[]) => number;

it("totals the lines", () => {
  const sum = total([2, 3]);

  expect(sum).toBe(5);
});
```
