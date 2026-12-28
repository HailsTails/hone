# The review projection

A check bound to the `review` engine is never passed or failed. `hone project` writes `hone.review.json` at the repository root, for a reviewer, person or agent, to apply. `hone check` fails while the file is missing or out of date.

```json
{
  "version": 1,
  "checks": [
    {
      "check": "port-named-for-a-mechanism#review",
      "title": "Port named for a mechanism",
      "symptom": "node_modules/@hailstails/hone/rules/typescript/symptoms/port-named-for-a-mechanism.md",
      "rules": ["node_modules/@hailstails/hone/rules/rules/ports-declared-inside.md"],
      "lenses": [
        { "name": "naming", "file": "node_modules/@hailstails/hone/methods/lenses/naming.md" }
      ]
    }
  ]
}
```

| Field | What it holds |
|---|---|
| `version` | The file's format, `1` |
| `checks` | One entry for each selected review check |
| `check` | The check's address, with its rule set when it is a team's |
| `title` | The symptom's title |
| `symptom` | The symptom's page. Absent when the symptom has none |
| `rules` | The pages of the rules and principles the symptom may indicate, each once |
| `lenses` | The lenses those rules and principles name, each once, with its page |

Each path is from the repository root, with forward slashes. A page in the installed package is named through `node_modules/@hailstails/hone`, so a new version or a change of peers leaves the file as it was.

When no review check is selected the file lists none. Delete it once nothing reads it.
