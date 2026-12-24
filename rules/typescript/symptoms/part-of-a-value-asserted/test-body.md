# test-body

A partial object matcher, or a match on a value's type alone, in a test file. See the other [test-body checks](../../../README.md#checks-the-test-body-checks).

## Flags

### A partial object match
A call to `toMatchObject` or `expect.objectContaining` on an `expect` chain, including one passed to another matcher such as `toHaveBeenCalledWith(expect.objectContaining(…))`, and a negated one: `not.toMatchObject` or `expect.not.objectContaining`. For a negated match, assert the whole expected value when it is known, or the forbidden property directly. Edition 1.

### A type-only match
A call to `expect.any(…)` with any constructor, such as `toEqual({ placedAt: expect.any(String) })` or `toHaveBeenCalledWith(expect.any(Function))`. It checks the value's type and drops the value, so the test passes whatever the unit gives back of that type. Edition 5.

## Margin

- Not flagged: `toEqual`, `toStrictEqual` and the other whole-value matchers; `expect.arrayContaining`, `expect.stringContaining`, `expect.anything()`, `toBeTypeOf` and `toBeInstanceOf`, which this check leaves alone; and `expect.any(…)` at editions before 5.
