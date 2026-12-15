# test-body

Calls passed to `expect` in a test file. See the other [test-body checks](../../../README.md#checks-the-test-body-checks).

## Flags

### A call passed to expect
A call, awaited or not, as the value `expect(...)`, `expect.soft(...)` or `expect.poll(...)` reads, also before `.rejects` or `.resolves`, wherever the `expect` sits, including a function the test passes on such as a `waitFor` callback, a `vi.fn` body or an object-literal method. Edition 1.

### A call inside an array or object passed to expect
A call anywhere inside an array or object literal that `expect(...)` reads, such as `expect([write(a), write(b)])` or `expect({ saved: await save(order) })`. Edition 4.

## Margin

- Not flagged: a function passed for a throw assertion, such as `expect(() => act()).toThrow()`, a name, a property read of a name such as `spy.mock.calls`, and an awaited name.
- A call inside a computed value, such as `expect(rows.find(isA))`, gives this finding and [computed-value-in-a-test#test-body](../computed-value-in-a-test/test-body.md).
- Arranging after the act needs to know which statement is the act. Syntax cannot tell, so that stays with review.
