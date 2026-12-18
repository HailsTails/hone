# test-body

A module constant only one test reads. See the other [test-body checks](../../../README.md#checks-the-test-body-checks).

## Flags

### A module constant one test reads
A `const` at the top level of a test file, not exported and with a value, whose name exactly one `it` or `test` body reads, once or more, including inside a callback in that body, and that nothing else in the file reads. Edition 1.

## Margin

- Not flagged: a constant two or more tests read; a constant an `it.each` table, a hook such as `beforeEach`, a `describe` body or another module constant reads; an exported constant; a `declare const`; a `let`; a constant declared inside a `describe`; a constant read only by a test whose body is an expression rather than a block.
