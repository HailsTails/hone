# Call inside an assertion

```json
{
  "group": "Tests",
  "seen": "A call, awaited or not, written as the value an assertion reads.",
  "mayIndicate": [
    {
      "case": "states-what-the-unit-gives-back-for-one-case-or-several",
      "points": [
        {
          "rule": "arrange-act-assert-apart"
        }
      ]
    }
  ],
  "breachUsuallySits": "in the test",
  "seenBy": [
    "syntax"
  ],
  "reports": "seen",
  "recipes": [
    "bound-result-asserted"
  ],
  "correctUses": []
}
```

Bind what the act gives back to a name, then assert that name. Helen's ruling on the one-line form was that it is "nigh unreadable".
