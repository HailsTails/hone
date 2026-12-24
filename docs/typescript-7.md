# On TypeScript 7

TypeScript 7's `typescript` package has no compiler API, and Hone's `walker` engine and the typescript-eslint packages its ESLint and Oxlint checks reuse, and Hone's own reading of `tsconfig.json` for Oxlint checks that read types, load `typescript` by name and need that API. A repository whose `tsc` is TypeScript 7 keeps it and installs TypeScript 6 beside it under the name `typescript`, the layout the [TypeScript 7.0 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) gives for tools. In the root `package.json`:

```json
"devDependencies": {
  "typescript": "npm:@typescript/typescript6@<6.x version>",
  "@typescript/native": "npm:typescript@<7.x version>"
}
```

npm and pnpm both install it, and `tsc` still runs TypeScript 7 (`npm exec -- tsc --version`, or `pnpm exec tsc --version`). Every tool that loads `typescript` gets TypeScript 6, and `tsc6` runs it from the command line. pnpm warns that typescript-eslint's optional `@typescript/native` peer asks for TypeScript 7.1; the checks run regardless. Without this layout, npm refuses the install against Hone's `typescript` peer range, and with pnpm every `walker` and ESLint check and every Oxlint check that reuses a typescript-eslint rule or reads types fails to load.
