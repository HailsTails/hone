# A missing reference

```jsonc packages/web/tsconfig.json
{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }
```

Add the config the reference names, extending the shared base, so TypeScript resolves the chain:

```jsonc packages/web/tsconfig.json
{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }
```

```jsonc packages/web/tsconfig.app.json
{ "extends": "../../tsconfig.base.json", "include": ["src"] }
```

```jsonc tsconfig.base.json
{ "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": true, "exactOptionalPropertyTypes": true, "noImplicitOverride": true, "noFallthroughCasesInSwitch": true, "noPropertyAccessFromIndexSignature": true, "useUnknownInCatchVariables": true } }
```
