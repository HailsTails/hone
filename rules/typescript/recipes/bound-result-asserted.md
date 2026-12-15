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
