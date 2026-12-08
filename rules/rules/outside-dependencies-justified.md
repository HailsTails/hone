# Outside dependencies justified

```json
{
  "principle": "outside-risk-is-carried-on-purpose",
  "standing": "accepted",
  "namedBans": [
    "lodash"
  ]
}
```

- **What must hold:** Every direct dependency, tools included, has a record that names the native way it was weighed against and why that way was not enough.
- **Source:** Ours: a written reason for every outside dependency.

To enforce a team’s package ban at imports, follow the [import-or-require settings](../typescript/symptoms/outside-import-past-a-boundary/import-or-require.md#settings).
