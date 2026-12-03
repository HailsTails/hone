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
- **Industry name:** Delta Assertion is close (Meszaros); here the structure is asserted, not the text.

## Examples

### Building an expected value from a template
```ts
declare const folder: string;
declare const describeFailure: (root: string) => { readonly root: string; readonly text: string };
const failure = describeFailure(folder);
expect(failure.text).toBe(`cannot read ${folder}`);
```

Assert the runtime value as a field, and the text where it is built, with a written-out root:

```ts
declare const folder: string;
declare const describeFailure: (root: string) => { readonly root: string; readonly text: string };
const failure = describeFailure(folder);
expect(failure.root).toBe(folder);
const written = describeFailure("/repository");
expect(written).toEqual({ root: "/repository", text: "cannot read /repository" });
```
