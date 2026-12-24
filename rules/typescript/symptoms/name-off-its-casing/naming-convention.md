# naming-convention

A name that breaks the naming convention for its kind.

## Flags

Needs ESLint adopted through projection or Oxlint. Both use typescript-eslint's `naming-convention`.

- Enum members are CONSTANT_CASE. `const` bindings are CONSTANT_CASE, camelCase or PascalCase.
- Object literal names are camelCase. Type properties are camelCase or PascalCase and type methods are camelCase.
- Other variables, functions and parameters are camelCase or PascalCase. A leading or trailing `_` or `$` is allowed.
- Type names are PascalCase. Class members are camelCase. Static properties and accessors may also be CONSTANT_CASE.
- Default imports, including `import { default as name }`, are camelCase, PascalCase or CONSTANT_CASE. Namespace imports are camelCase or PascalCase.
- Consecutive capitals are allowed (`agentID`, `HTTPServer`).
- Property and member names that need quotes, shorthand object destructuring, overriding class members and unused bindings whose name starts with `_` are ignored.
- This check skips named imports with an unquoted, non-default imported name (such as `import { a as b }`), renamed exports, `export * as` aliases, TypeScript `namespace` and `module` names, and `catch` parameters.
- Inside types, the check skips function type and method signature parameters, index signature keys, mapped type keys, and names introduced with `infer`.
- Edition 2 reports the flagged name on both engines. Edition 1, the default, reports no name.
