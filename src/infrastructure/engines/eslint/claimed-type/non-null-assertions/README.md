# Non-null assertions ESLint piece

`piece.json` names the namespace and rule. The piece reuses ESLint's `no-restricted-syntax` with two selectors as its options:

- `TSNonNullExpression` flags every non-null assertion, `x!`.
- `[definite=true]` flags every definite assignment assertion, `let x!: T` and `field!: T`, which no typescript-eslint rule reports.
