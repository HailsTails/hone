# filename-case

A file name outside the casing of its folder: kebab-case or PascalCase, unless [`casing`](../../../../README.md#honeconfigjson) in `hone.config.json` declares another. The finding then names the entry: `judged by: casing of web, files in PascalCase`.

## Flags
Needs ESLint adopted through the projection, or Oxlint.
- The file name before its first dot is checked, after trimming edge `_`: it must be in a casing of its folder. Each later dot segment may also be kebab-case, PascalCase or lowercase.
- One leading `.`, `+` or `$` is ignored.
- Route names such as `[slug].ts` and `(group).ts` pass.
- A bad name is reported at line 1.
