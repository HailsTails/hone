# Bound result asserted

```json
{
  "serves": [
    {
      "rule": "arrange-act-assert-apart"
    }
  ],
  "standing": "accepted",
  "reason": {
    "text": "Helen, 24 Nov: arranging, acting and asserting in one line is \"nigh unreadable\".",
    "standing": "accepted"
  },
  "examples": [
    {
      "anchor": "a-call-passed-to-expect",
      "answers": [
        {
          "check": "call-inside-an-assertion#test-body",
          "form": "a-call-passed-to-expect"
        }
      ]
    }
  ]
}
```

- **Method:** Write the input out, bind what the act gives back to a name, then assert that name. A blank line sits between the act and the assertion. Inside a callback such as `waitFor`, bind there too.
- **You can tell because:** No `expect` is handed a call. Each test reads as input, act, assertion.
- **Industry name:** Arrange-Act-Assert (Wake); Four-Phase Test (Meszaros).

## Examples

### A call passed to expect
```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
expect(createTotal({ lines: [2, 3] })).toBe(5);
```

Bind the result, then assert it:

```ts
declare const createTotal: (order: { readonly lines: readonly number[] }) => number;
const total = createTotal({ lines: [2, 3] });

expect(total).toBe(5);
```
