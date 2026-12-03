# States what the unit gives back, for one case or several

```json
{
  "standing": "accepted",
  "owes": [
    {
      "principle": "tests-are-ours"
    },
    {
      "principle": "one-place-decides"
    },
    {
      "rule": "straight-through-tests"
    },
    {
      "rule": "arrange-act-assert-apart"
    }
  ]
}
```

Each test is one complete, distinct case. The expected value is written out, never worked out. Several cases are each written out; nothing in the test builds or picks them. What the unit gives back is bound to a name before it is asserted. No throw or catch in a test.
