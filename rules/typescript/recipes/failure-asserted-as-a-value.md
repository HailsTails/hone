# Failure asserted as a value

- **Method:** A failure is checked as the returned variant: `expect(result).toEqual({ outcome: "failure", ... })`. An adapter whose caller's contract is a throw is checked with `expect(call).toThrow(...)`.
- **You can tell because:** No `try`, `catch` or `throw` in any test.
- **Industry name:** none; it follows from Failures are values.

## Examples

### A try block
```ts
declare const load: (path: string) => string;
try {
  load("missing.json");
} catch (error) {
  expect(error).toBeInstanceOf(Error);
}
```

Assert the returned variant:

```ts
declare const load: (path: string) => { readonly outcome: "ok"; readonly value: string } | { readonly outcome: "failure"; readonly kind: "missing" };
const loaded = load("missing.json");

expect(loaded).toEqual({ outcome: "failure", kind: "missing" });
```

For an adapter whose caller's contract is a throw, assert the throw:

```ts
declare const load: (path: string) => string;
const call = () => load("missing.json");
expect(call).toThrow(Error);
```
