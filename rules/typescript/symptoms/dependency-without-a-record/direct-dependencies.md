# direct-dependencies

```json
{
  "findingSpecifics": ["outside-party"],
  "misses": "Dependencies a manifest does not list, such as a tool fetched at run time or a global install, the `packageManager` and `engines` fields, and manifests other than package.json.",
  "settingsTracedTo": "`generated`: a manifest it holds is not read."
}
```

A direct dependency that no dependency record names.

## Flags

- Each name under `dependencies`, `devDependencies`, `optionalDependencies` and `peerDependencies` in a tracked `package.json`, once per manifest, at its first listing.
- An `npm:` alias counts as the package it names.
- A package whose own `package.json` is tracked in the repository is its own code, not a dependency, as is a `workspace:` version or a `file:` or `link:` path to a tracked folder.
- `bundledDependencies`, `overrides` and `resolutions` add no names.
- A manifest under a `generated` entry, or a folder tools write such as `node_modules` or `dist`, is not read.
- One dependency record answers the name in every manifest. A named ban is found even with a record, since its record is refused at load.

## Example

```jsonc
{ "dependencies": { "left-pad": "1.3.0" } }
```

## Fix

Record in `hone-records/dependency-records.json` the native way weighed and why it was not enough, or remove the dependency.
