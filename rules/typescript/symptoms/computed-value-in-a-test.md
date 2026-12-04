# Computed value in a test

```json
{
  "group": "Tests",
  "seen": "A test that builds or picks a value: array methods, `find`, `Math.*`, `Object.assign`, `Object.fromEntries`, `Array.from` or a spread over a list. Calls on the unit's own API are not included.",
  "mayIndicate": [
    {
      "case": "states-what-the-unit-gives-back-for-one-case-or-several",
      "points": [
        {
          "rule": "straight-through-tests"
        }
      ]
    },
    {
      "case": "uses-what-a-collaborator-gives-back",
      "points": [
        {
          "rule": "written-out-answers"
        }
      ]
    }
  ],
  "breachUsuallySits": "in the test, or in logic no unit owns",
  "seenBy": [
    "syntax"
  ],
  "reports": "seen",
  "recipes": [
    "whole-written-out-expectation",
    "it-each-over-typed-rows",
    "runtime-value-asserted-whole"
  ],
  "correctUses": []
}
```

Use `structuredClone`, deterministic `Math` operations, `Map` and `URL` directly in business logic. Write out a test's expected value without computing it with those built-ins.

Helen's ruling on computing the expected value was "Math and map are deterministic logic. Banned in tests."
