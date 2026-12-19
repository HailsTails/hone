# Value written in its test

- **Method:** A value only one test uses is written in that test, in its arrange. A module constant holds only a value several tests share.
- **You can tell because:** Every module constant in a test file is read by more than one test, an `it.each` table or a hook.
- **Industry name:** In-line Setup (Meszaros).

## Examples

### A module constant one test reads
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
