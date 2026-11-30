# parameter-reassignment

```json
{
  "misses": "a local `let` in production.",
  "settingsTracedTo": "none."
}
```

Assigning to, incrementing or destructuring into a parameter itself.

## Flags

Select this check on ESLint or Oxlint and project the configuration for that engine.

- Both engines use `no-param-reassign` with `{ "props": false }`.
- It flags assigning to a parameter, incrementing or decrementing it, and destructuring-assigning into it.
- A parameter's fields are not checked here; the walker's [`parameter-mutation`](../write-into-a-parameter/parameter-mutation.md) check covers them.
