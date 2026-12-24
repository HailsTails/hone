# closed-list-restated

A closed union of string literals written again as a list of the same strings.

## Flags

- In production `.ts` and `.tsx` files, a list of two or more distinct strings that holds exactly the members of a `type` alias's union of string literals, in any order, when that union is declared in the same file or in a file it imports.
- The list is flagged when it is the first argument of an `.enum(...)` call, such as `z.enum([...])`, or the value of a top-level variable (`const` or `let`), through any `as`, `satisfies` or parentheses.
- A list passed as any other value or declared inside a function, a list that repeats a string or holds only some of the members, and a union with a member that is not a string are left alone.

## Example
```ts
export type Standing = "accepted" | "proposed";
const standingSchema = z.enum(["accepted", "proposed"]);
```

## Fix
```ts
export const STANDINGS = ["accepted", "proposed"] as const;
export type Standing = (typeof STANDINGS)[number];
const standingSchema = z.enum(STANDINGS);
```
The list holds the decision once, and the type is read from it.
