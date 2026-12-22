# Failure asserted as a value

- **Method:** A failure is checked as the returned variant: `expect(result).toEqual({ outcome: "failure", ... })`. An adapter whose caller's contract is a throw is checked with `expect(call).toThrow(...)`.
- **You can tell because:** No `try`, `catch` or `throw` in any test.
- **Industry name:** none; it follows from Failures are values.
