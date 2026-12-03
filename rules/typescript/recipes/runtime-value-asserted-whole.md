# Runtime value asserted whole

```json
{
  "serves": [
    {
      "rule": "straight-through-tests"
    }
  ],
  "standing": "accepted",
  "reason": {
    "text": "A runtime value cannot be written out, but it is not worked out either: what a template works out is the text around it, and that is the building unit's job.",
    "standing": "proposed"
  },
  "examples": [
    {
      "anchor": "building-an-expected-value-from-a-template",
      "answers": [
        {
          "check": "computed-value-in-a-test#test-body",
          "form": "building-an-expected-value-from-a-template"
        }
      ]
    }
  ]
}
```

- **Method:** Where an expected value holds something only the run knows, such as a temporary folder or a command's output, assert that value as itself: a bound name, or a field of a written-out structure. Assert the text built around it in the building unit's own test, with the input written out.
- **You can tell because:** No expected value is a template with a substitution. The text around a runtime value is asserted once, where it is built.
- **Industry name:** none; it follows from Straight-through tests.

## Examples

### Building an expected value from a template
```ts
declare const folder: string;
declare const readFailureText: (root: string) => string;
const text = readFailureText(folder);
expect(text).toBe(`cannot read ${folder}`);
```

Assert the runtime value as a field of a structure that carries no text:

```ts
declare const folder: string;
declare const readFailure: (root: string) => { readonly kind: "unreadable"; readonly root: string };
const failure = readFailure(folder);
expect(failure).toEqual({ kind: "unreadable", root: folder });
```

Assert the text in the test of the unit that builds it, with the root written out:

```ts
declare const mapFailureToText: (failure: {
  readonly kind: "unreadable";
  readonly root: string;
}) => string;
const text = mapFailureToText({ kind: "unreadable", root: "/repository" });
expect(text).toBe("cannot read /repository");
```
