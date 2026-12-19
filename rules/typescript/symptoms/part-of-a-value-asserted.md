# Part of a value asserted

Assert the whole value the unit gives back with `toEqual`, and bind what only the run knows.

For a negated match, `not.toEqual` with the same part passes whenever the value has one more key. Assert the whole expected value when it is known, or the forbidden property directly, as in `expect(order.total).not.toBe(4)`.
