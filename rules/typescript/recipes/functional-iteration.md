# Functional iteration

```json
{
  "serves": [
    {
      "rule": "doer-or-orchestrator"
    },
    {
      "principle": "no-hidden-effects"
    }
  ],
  "standing": "accepted",
  "reason": {
    "text": "\"For of mutates by its nature. It doesn't return. It's state holding required or side effect based.\"; \"no for of, use functional paradigms and avoid mutation, this solution is rejected\"",
    "standing": "accepted"
  }
}
```

- **Method:** Work over several values uses `map`, `filter`, `flatMap` or `reduce`, returning new values. No `for`, `for…of` or `while`. A stream is drained with `for await` only in its source's adapter, at an authorised location.
- **You can tell because:** No loop keyword outside a recorded drain. Nothing is pushed into an outer binding.
- **Industry name:** Collection Pipeline; Replace Loop with Pipeline (Fowler).

> For each void callback is same symptoms. It's effectively if you have an arbitrary side effect to trigger. Like fan out of event pushing it can be utilised. But needs judgement that it's the best choice. And often a map capturing the results or promises is just as effective.
>
> — [Helen's ruling on void `forEach` callbacks](https://github.com/HailsTails/hone/issues/198#issuecomment-7029880666)
