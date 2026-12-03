# Schema past its adapter

```json
{
  "group": "Text and schemas past their reader",
  "seen": "A schema, a `.parse` call or a `z.infer` type outside the producer's adapter, or the same value parsed twice.",
  "mayIndicate": [
    {
      "case": "reads-data-from-outside",
      "points": [
        {
          "principle": "no-leak-across-a-boundary"
        }
      ]
    },
    {
      "case": "gives-a-value-its-type",
      "points": [
        {
          "rule": "declared-not-asserted"
        }
      ]
    }
  ],
  "breachUsuallySits": "in the adapter, which hands the wire type inward instead of mapping it",
  "seenBy": [
    "graph"
  ],
  "reports": "seen",
  "recipes": [
    "zod-at-the-producers-adapter"
  ],
  "correctUses": [
    {
      "situation": "an outside model adopted as ours",
      "kind": "authorised-location",
      "at": "with a why-chain naming the outside model adopted as ours"
    }
  ]
}
```

A `z.infer` type is not a business-logic type: it is not our own type, and it puts an outside dependency's type in a signature.

> "json and Zod indicate a boundary about external behaviour. Same with clock."
>
> "Zod is the wire. We can use infer to create a native type we then use on an adapter to create our domain object."
