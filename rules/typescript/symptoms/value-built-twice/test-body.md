# test-body

A call repeated in one `it` or `test` body. See the other [test-body checks](../../../README.md#checks-the-test-body-checks).

## Flags

### A call repeated with the same arguments
A call written out again in the same test body with the same arguments, each a string, number or boolean literal, a `SCREAMING_CASE` constant, or an array or object of those, such as `createRepoPath("src/a.ts")` twice. Edition 1.

## Margin

- Not flagged: a call that stands as its own statement, awaited or not, which keeps no value (`await cache.invalidate("cart")` twice proves the act can repeat); a call that sets up a double (`mockReturnValueOnce("absent")` twice is how a double answers twice); a call on `expect`, `assert` or `vi`; a call with no arguments, which is often a repeated act; a call inside a function the test passes on.
