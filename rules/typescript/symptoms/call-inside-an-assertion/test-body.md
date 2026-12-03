# test-body

```json
{
  "flagsBeyondTheSymptom": "a query, such as `screen.getByRole(\"button\")`, and a double, such as `vi.fn()`: syntax cannot tell an act from a query.",
  "misses": "a call passed to `assert`.",
  "settingsTracedTo": "none."
}
```

Calls passed to `expect` in a test file. See the other [test-body checks](../../../README.md#checks-the-test-body-checks).

## Flags

### A call passed to expect
A call, awaited or not, as the value `expect(...)` or `expect.soft(...)` reads, wherever the `expect` sits, including a function the test passes on such as a `waitFor` callback, a `vi.fn` body or an object-literal method. Edition 1.

## Margin

- Not flagged: a function passed for a throw assertion, such as `expect(() => act()).toThrow()`, a name, a property read such as `spy.mock.calls`, an awaited name, and `new`.
- A call inside a computed value, such as `expect(rows.find(isA))`, gives this finding and [computed-value-in-a-test#test-body](../computed-value-in-a-test/test-body.md).
- Arranging after the act needs to know which statement is the act. Syntax cannot tell, so that stays with review.
