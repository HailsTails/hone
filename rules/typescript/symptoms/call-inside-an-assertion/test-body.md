# test-body

Calls passed to `expect` in a test file. See the other [test-body checks](../../../README.md#checks-the-test-body-checks).

## Flags

### A call passed to expect
A call, awaited or not, as the value `expect(...)`, `expect.soft(...)` or `expect.poll(...)` reads, also before `.rejects` or `.resolves`, wherever the `expect` sits, including a function the test passes on such as a `waitFor` callback, a `vi.fn` body or an object-literal method. Edition 1.

### A call inside the value passed to expect
A call anywhere inside the value `expect(...)` reads, outside a function it passes on: in an array or object literal, under a property read, or in a template or sum, such as `expect([write(a), write(b)])`, `expect({ saved: await save(order) })`, `expect(schema.safeParse(input).success)` or `expect(vi.mocked(read).mock.calls)`. Edition 4.

## Margin

- Not flagged: a function passed for a throw assertion, such as `expect(() => act()).toThrow()`, a name, a property read of a name such as `spy.mock.calls`, and an awaited name.
- `vi.mocked(read)` is a call: bind it in arrange (`const reads = vi.mocked(read)`), or declare the double as a typed `vi.fn`, then assert `reads.mock.calls`.
- A call inside a computed value, such as `expect(rows.find(isA))`, gives this finding and [computed-value-in-a-test#test-body](../computed-value-in-a-test/test-body.md).
- Arranging after the act needs to know which statement is the act. Syntax cannot tell, so that stays with review.
