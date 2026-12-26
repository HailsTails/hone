# A reference cycle

```jsonc packages/web/tsconfig.json
{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }
```

```jsonc packages/web/tsconfig.app.json
{ "files": [], "references": [{ "path": "./tsconfig.json" }] }
```

Reference only downward, from the solution to its projects, so no config reaches itself:

```jsonc packages/web/tsconfig.json
{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }
```

```jsonc packages/web/tsconfig.app.json
{ "extends": "../../tsconfig.base.json", "include": ["src"] }
```

```jsonc tsconfig.base.json
{ "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": true, "exactOptionalPropertyTypes": true, "noImplicitOverride": true, "noFallthroughCasesInSwitch": true, "noPropertyAccessFromIndexSignature": true, "useUnknownInCatchVariables": true } }
```
