# throw-only-error

```json
{
  "settingsTracedTo": "none."
}
```

A `throw` of something that is not an error object.

## Flags
Select this check on ESLint or Oxlint and project the configuration for that engine.
- A `throw` of a literal, an object literal, a binary expression, a template or tagged template, or `undefined` is flagged. It follows the thrown value through `a ? b : c`, `a || b`, assignment and sequence expressions.
- Allowed: `new Error(...)`, identifiers, calls and member access.
- The check applies to both production and test files in the selected engine's scope.
