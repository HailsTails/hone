# Outside dependency vocabulary for basic logic

```json
{
  "group": "Names, prose and files",
  "seen": "An import of a utility or functional outside dependency (lodash, fp-ts) for branching, matching, transforming or results.",
  "mayIndicate": [
    {
      "case": "writes-basic-logic",
      "points": [
        {
          "principle": "our-code-reads-in-the-common-language"
        }
      ]
    },
    {
      "case": "takes-an-outside-dependency",
      "points": [
        {
          "rule": "outside-dependencies-justified"
        }
      ]
    }
  ],
  "breachUsuallySits": "in the dependency",
  "seenBy": [
    "graph"
  ],
  "reports": "seen",
  "recipes": [],
  "correctUses": []
}
```

Do not import `neverthrow`, `ts-pattern`, `fp-ts` or `type-fest`. lodash is banned by name: no record makes it correct, and existing use is held as debt.

> "Lodash is banned. Personal rule."
