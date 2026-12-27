# naming-convention

A name that breaks the naming convention for its kind.

## Flags

Needs ESLint adopted through projection or Oxlint. Both use typescript-eslint's `naming-convention`.

These are the defaults. [`casing`](../../../../README.md#honeconfigjson) in `hone.config.json` declares another casing for a kind of name, folder by folder. A finding in such a folder names the entry, `judged by: casing of web, constant in camelCase, any other kind in Hone's default`, whichever kind of name it is on.

- Enum members are CONSTANT_CASE. `const` bindings are CONSTANT_CASE, camelCase or PascalCase.
- Object literal names are camelCase. Type properties are camelCase or PascalCase and type methods are camelCase.
- Other variables, functions and parameters are camelCase or PascalCase. A leading or trailing `_` or `$` is allowed.
- Type names are PascalCase. Class members are camelCase. Static properties and accessors may also be CONSTANT_CASE.
- Default imports, including `import { default as name }`, are camelCase, PascalCase or CONSTANT_CASE. Namespace imports are camelCase or PascalCase.
- Consecutive capitals are allowed (`agentID`, `HTTPServer`).
- Property and member names that need quotes, shorthand object destructuring, overriding class members and unused bindings whose name starts with `_` are ignored.
- Edition 3 also checks, on both engines, the names typescript-eslint skips: the local name of a renamed import (`import { a as b }`) and the exported name of a renamed export, each cased as a default import; `export * as` names, cased as a namespace import; TypeScript `namespace` and `module` names, cased as types; `catch` parameters, function type and method signature parameters and index signature keys, cased as parameters; and mapped type keys and names introduced with `infer`, cased as types. Editions 1 and 2 skip them.
- Edition 2 reports the flagged name on both engines. Edition 1, the default, reports no name.
- Edition 3 checks a `catch` binding starting with `_` too, since it can't tell whether the binding is used. It doesn't check names renamed or array-destructured inside a `catch` or a type signature.
- An ESLint or Oxlint projection written before edition 3 runs the earlier rule. Rerun `hone project` after selecting edition 3.
