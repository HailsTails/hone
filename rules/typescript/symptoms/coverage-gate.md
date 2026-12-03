# Coverage gate

```json
{
  "group": "Tests",
  "seen": "A coverage percentage threshold in test config.",
  "mayIndicate": [
    {
      "case": "gives-each-unit-its-test",
      "points": [
        {
          "rule": "tested-where-its-owned"
        }
      ]
    }
  ],
  "breachUsuallySits": "in the config",
  "seenBy": [
    "files"
  ],
  "reports": "seen",
  "recipes": [
    "companion-test-file"
  ],
  "correctUses": []
}
```

Coverage is a diagnostic to read for untested behaviour, not a gate to pass.
