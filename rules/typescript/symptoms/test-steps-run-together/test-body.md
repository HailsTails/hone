# test-body

How the statements of an `it` or `test` body sit around its first `expect`. See the other [test-body checks](../../../README.md#checks-the-test-body-checks).

## Flags

### An assertion straight after a step
The first assertion, with any `assert` or call-free binding run directly above it, follows a statement with no blank line between them. Edition 1.

### Arrange and act in one paragraph
Two or more statements before the first assertion with no blank line among them, where a statement that does work, such as a call, reads a name an earlier one declares. Edition 1.

### A step after the first assertion
A statement after the first assertion that is not an `expect`, an `assert` or a call-free binding, such as `const [first] = rows`. Edition 1. The padding forms follow `vitest/padding-around-expect-groups`.

## Margin

- Not flagged: steps that read none of each other's names, such as two independent acts; a name met only as a member, an object key or a type; a promise one step starts and a later one awaits; a later statement that does no work, such as `const [first] = rows`. `expect.assertions(n)` and other `expect` setup count as steps.
- Where arrange already holds a blank line, syntax cannot tell where the act starts, so a missing blank line between arrange and act stays with review.
