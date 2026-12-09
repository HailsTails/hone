# stub-implementation

```json
{
  "misses": "Hand-written doubles, aliased factories, computed members and mockImplementationOnce. Edition 1 also misses jest.fn calls with an implementation.",
  "settingsTracedTo": "test files are what `testFiles` declares: the adopter's convention."
}
```

`vi.fn(<implementation>)` and `.mockImplementation(...)`. Edition 2 adds `jest.fn(<implementation>)`.

## Flags

- Test files only: the `.ts` and `.tsx` files `testFiles` names. Generated folders such as `node_modules`, `dist`, `build` and `coverage` are skipped.
- A `vi.fn(...)` call with any argument, and in edition 2 a `jest.fn(...)` call with any argument.
- A call to `mockImplementation` on any receiver, with or without arguments. This includes `jest.spyOn(...).mockImplementation(...)` in both editions.
- Allowed: `vi.fn()`, `jest.fn()`, `.mockReturnValue(...)`, `.mockResolvedValue(...)`, `.mockReturnValueOnce(...)` and `.mockImplementationOnce(...)`.
- `.mockImplementationOnce(...)` is not flagged even though it takes an implementation; whether that implementation gives the double behaviour is left to review.
- The source rule is wider (no real I/O, no real collaborators). Whether a unit is isolated is left to review.

## Example

```ts
const clock = { now: vi.fn(() => 1) };
```

## Fix

```ts
const clock = { now: vi.fn().mockReturnValue(1) };
```

The Jest version gives back the same value.

```ts
const clock = { now: jest.fn().mockReturnValue(1) };
```

Return a canned value: that double is a stub. If the double needs logic, the seam is probably too wide.
