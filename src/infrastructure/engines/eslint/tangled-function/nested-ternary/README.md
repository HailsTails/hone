# tangled-function#nested-ternary ESLint piece

This piece runs the `nested-ternary` check through ESLint. It is one rule, `no-nested-ternary`, under the namespace `hone-tangled-function-nested-ternary`. It reuses ESLint's `no-nested-ternary` with default options.

## Adopting the rule

The projection is the only supported way to adopt the rule. Run core's project command for your repository; it writes `disciplines.eslint.mjs` at the repository root, which enables every selected rule and carries your recorded exceptions. Spread its default export last in your flat config. Core's governance run checks that the projection's effect is in force, so enabling the rule some other way is not supported and fails the run as `not-included` once any exception is recorded for it.
