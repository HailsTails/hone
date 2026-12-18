# Bound result asserted

- **Method:** Write the input out, bind what the act gives back to a name, then assert that name. A blank line sits between the act and the assertion. Inside a callback such as `waitFor`, bind there too.
- **You can tell because:** No `expect` is handed a call. Each test reads as input, act, assertion.
- **Industry name:** Arrange-Act-Assert (Wake); Four-Phase Test (Meszaros).

## Examples

### A call passed to expect
```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
expect(createTotal({ lines: [2, 3] })).toBe(5);
```

Bind the result, then assert it:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
const total = createTotal({ lines: [2, 3] });

expect(total).toBe(5);
```

### A promise passed to expect
```ts
declare const save: (order: { readonly lines: readonly number[] }) => Promise<string>;
await expect(save({ lines: [] })).rejects.toThrow("an order needs lines");
```

Bind the promise, then assert how it settles. `.resolves` takes the same binding:

```ts
declare const save: (order: { readonly lines: readonly number[] }) => Promise<string>;
const saved = save({ lines: [] });

await expect(saved).rejects.toThrow("an order needs lines");
```

### A mocked double passed to expect
```ts
declare const send: (text: string) => void;
declare const notify: (send: (text: string) => void) => void;
notify(send);
expect(vi.mocked(send)).toHaveBeenCalledWith("ready");
```

Bind the typed double first:

```ts
declare const send: (text: string) => void;
declare const notify: (send: (text: string) => void) => void;
const sent = vi.mocked(send);

notify(send);

expect(sent).toHaveBeenCalledWith("ready");
```

### An act straight above its assertion
```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };

  const total = createTotal(order);
  expect(total).toBe(5);
});
```

Put a blank line before the first assertion:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };

  const total = createTotal(order);

  expect(total).toBe(5);
});
```

### Arrange and act in one paragraph
```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };
  const total = createTotal(order);

  expect(total).toBe(5);
});
```

Put a blank line between the input and the act:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals the order", () => {
  const order = { lines: [2, 3] };

  const total = createTotal(order);

  expect(total).toBe(5);
});
```

### A step after the first assertion
```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals each order", () => {
  const first = createTotal({ lines: [2, 3] });

  expect(first).toBe(5);
  const second = createTotal({ lines: [1] });
  expect(second).toBe(1);
});
```

Bind every result before the first assertion:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
it("totals each order", () => {
  const first = createTotal({ lines: [2, 3] });
  const second = createTotal({ lines: [1] });

  expect(first).toBe(5);
  expect(second).toBe(1);
});
```

### A call repeated with the same arguments
```ts
declare const createPath: (text: string) => string;
declare const join: (first: string, second: string) => string;
it("joins a path to itself", () => {
  const joined = join(createPath("src/a.ts"), createPath("src/a.ts"));

  expect(joined).toBe("src/a.tssrc/a.ts");
});
```

Build the input once, bind it to a name and pass that name:

```ts
declare const createPath: (text: string) => string;
declare const join: (first: string, second: string) => string;
it("joins a path to itself", () => {
  const path = createPath("src/a.ts");

  const joined = join(path, path);

  expect(joined).toBe("src/a.tssrc/a.ts");
});
```
