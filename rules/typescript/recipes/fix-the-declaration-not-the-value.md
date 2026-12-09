# Fix the declaration, not the value

- **Method:** When a cast seems needed, narrow the declared input to the fields used, or tighten the generic so the checker proves it. No `as`, no `!`, no type guard of ours.
- **You can tell because:** Zero casts except `as const`.
- **Industry name:** none; ours.
