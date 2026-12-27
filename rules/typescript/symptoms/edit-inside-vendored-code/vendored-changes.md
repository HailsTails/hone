# vendored-changes

A file changed inside a folder `vendored` lists, while the folder's declared `version` stayed the same.

## Flags

- Reads `vendored` in `hone.config.json`. A file belongs to its deepest listed folder.
- A file of any type added, changed or deleted since the base revision, in a listed folder whose version the base's settings also declare. A file under `exclude`, or in a folder with its own `hone.config.json`, is not checked. A move is found at the old path and the new one.
- A folder whose `version` changed since the base, or that the base did not list, is a new version and is not judged.
- A run without a base revision finds nothing, and the report names the check as one with nothing to compare. A base git cannot read fails the run.
- Selecting the check with no `vendored` declared, or with one of its folders under `exclude`, is refused at settings load.

## Example

With `vendor/acme` listed at version `2.1.0`, before and after:

```diff
 // vendor/acme/client.ts
-export const retries = 3;
+export const retries = 5;
```

## Fix

```ts
// src/acme-extension/client.ts
export const client = createClient({ retries: 5 });
```

Undo the edit and make the change through the outside code's own options, in a folder of ours.

An edit no extension can make is held by an authorised location on its file, stating when to drop it. A deleted file's old path can be recorded too. The record is not judged while its file stays unchanged, so review every drift record in the folder when its `version` changes.

Putting a merged edit back is a change too. Keep its authorised location until that change has merged, then remove it.
