# default-arm

A `default:` arm inside a `switch`.

## Flags
- `.ts` and `.tsx` files, including tests and declaration files. Edition 2 adds `.mts` and `.cts` files and leaves declaration files out. Generated folders such as `node_modules`, `dist`, `build` and `coverage` are skipped.
- Edition 2 reads the syntax tree and flags every `default:` arm of a `switch`.
- Edition 1 reads line by line and counts braces. It misses a `default:` arm that follows a closing brace inside the switch, such as a case with its body in braces or one that returns an object, and flags other `default:` text inside a switch, such as an object key.
- Not found: a switch with no `default:` arm that leaves out a member, which [missing-member](missing-member.md) covers. List both.
- The check cannot tell whether the switch is over a closed union, so a switch over an open set (a plain string) needs an exception.

## Example
```ts
switch (event.kind) {
  case "opened": return open();
  default: return ignore();
}
```

## Fix
```ts
switch (event.kind) {
  case "opened": return open();
  case "closed": return ignore();
}
```
Name each remaining variant so the compiler checks exhaustiveness.
