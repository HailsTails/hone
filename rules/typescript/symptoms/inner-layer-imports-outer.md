# Inner layer imports outer

```json
{
  "group": "Layers and wiring",
  "seen": "A domain or business-logic file that imports an adapter or infrastructure file.",
  "mayIndicate": [
    {
      "case": "uses-a-system-or-service-outside-the-program",
      "points": [
        {
          "rule": "ports-declared-inside"
        },
        {
          "rule": "outside-dependencies-stay-at-boundaries"
        },
        {
          "principle": "external-behaviour-sits-at-a-boundary"
        }
      ]
    }
  ],
  "breachUsuallySits": "in the import, or in a port declared on the wrong side",
  "seenBy": [
    "graph"
  ],
  "reports": "seen",
  "recipes": [
    "port-in-a-module-of-its-own"
  ],
  "correctUses": []
}
```

Our own wrapper of an HTTP client is an adapter too: business logic takes it as a port passed in, never by import.

Where inner code imports outer code only for a type, move the type inward.
