# CD-1 ESLint piece

This piece enforces CD-1's `explicit-any` and `implicit-any-let` clauses through ESLint under the namespace `hone-cd1`, reusing typescript-eslint's `no-explicit-any`.

- `no-explicit-any` reuses typescript-eslint's rule with default options and flags every `any` type.
- `implicit-any-let` flags a `let` or `var` with neither a type annotation nor an initialiser in a `.ts` or `.tsx` file, once per declaration.

Exception records cover these clauses like any other discipline's, so existing `any` debt can be recorded while new `any` still fails.

## Adopting the rule

The projection is the only supported way to adopt these rules. Run core's project command for your repository; it writes `disciplines.eslint.mjs` at the repository root, which enables every selected rule and carries your recorded exceptions. Spread its default export last in your flat config. Core's governance run checks that the projection's effect is in force, so enabling these rules some other way is not supported and fails the run as `not-included` once any exception is recorded for it.
