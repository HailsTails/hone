# Set up ESLint for `eslint` checks

Skip this if every listed check runs on the `walker`. Otherwise, after writing `hone.config.json`, write the ESLint projection:

```bash
npm run --silent hone:project
```

It writes `hone.eslint.mjs`, the `hone.eslint.checks.mjs` it imports, and `hone.eslint.d.mts` and `hone.eslint.checks.d.mts`, which type them for a TypeScript config and which the projection leaves out of the checks' rules. Add all four to your formatter's ignore list: Hone compares each with what `hone project` writes. Spread its default export last in the repository's flat config. The projection sets rules only, so the config must also parse TypeScript, with the `@typescript-eslint/parser` that step 2 of [ADOPTING.md](../ADOPTING.md#2-install-the-hone-package) installs; without it the repository's own `eslint` run fails on the first type annotation while Hone's check still passes. A repository with no ESLint config yet can start from this `eslint.config.mjs`:

```js
import typescriptParser from "@typescript-eslint/parser";
import projection from "./hone.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"], languageOptions: { parser: typescriptParser } },
  ...projection,
];
```

To confirm it, run the repository's own `eslint` on one TypeScript file with a type annotation, for example `node_modules/.bin/eslint src/index.ts` with a file of your own; it must report findings or nothing, never `Parsing error`.

In a monorepo where ESLint resolves each file from its nearest config, `hone:project` also writes a `hone.eslint.mjs` slice, with its `hone.eslint.d.mts` declaration of the type, beside each package's tracked `eslint.config.*`, holding only that package's records with paths relative to the package and importing the root's `hone.eslint.checks.mjs`. Where one ESLint 9 run applies the root config to every file, package configs are never loaded and get no slice. A package config keeps its slice even in a folder the root config ignores, since a lint run from that package loads its own config without the root's ignores. A folder that tracks its own `hone.config.json` has its own Hone: the root run checks none of its files, writes no slice there and names the folder under `nested-repositories`. A root record on a file there is `stale`: run `hone prune-debt` at the root and keep the records that folder needs in its own `hone-records`. The root config spreads the root projection last, and each package config spreads its own slice last, never the root one:

```js
import projection from "./hone.eslint.mjs";

export default [
  { files: ["**/*.{ts,tsx,mts,cts}"] },
  ...projection,
];
```

A package whose `eslint.config.*` is generated and not tracked needs its folder listed so Hone writes its slice, and the slice spread where the tool takes extra configuration. Each listed folder must be one git tracks files under, spelled exactly as git spells it, or the check stops. sku is such a tool: it writes an ignored `eslint.config.mjs` on every command and applies `dangerouslySetESLintConfig` to it. For sku, list the package in `hone.config.json` and spread the slice in `sku.config.ts`:

```json
{ "eslintConfigRoots": ["packages/web"] }
```

```ts
import projection from "./hone.eslint.mjs";

export default {
  dangerouslySetESLintConfig: (skuEslintConfig) => [...skuEslintConfig, ...projection],
};
```

Run the tool's configure step (for sku, any sku command or `sku configure`) before the check, or nothing loads the slice. A package that spreads the root projection instead of its slice is reported only once a record answers a file in it, so silence is not proof the spread is right: run ESLint from the package folder on a file the check flags and see the same finding. [README.md](../README.md#package-slices) has the details. Hone detects which config the team's ESLint run applies from the installed `eslint` version and the lint scripts; see [README.md](../README.md#runtime). Detection is wrong when a task runner (turbo, nx, `pnpm -r`) starts ESLint 9 inside each package, because each package then uses its own config, and when ESLint 9 gets the lookup flag outside the scripts. In those repositories set the lookup in `hone.config.json`:

```json
{ "eslintConfigLookup": "nearest-to-file" }
```

Use `"nearest-to-file"` when ESLint runs per package, with ESLint 10, or with ESLint 9 and `--flag v10_config_lookup_from_file`. Use `"repository-root"` for one ESLint 9 run from the repository root, whose root `eslint.config.*` then applies to every file. To confirm the setting, lint a package file the way the team does (for example `pnpm exec eslint packages/a/src/x.ts` from where the lint script runs) and check that it reports the same finding the Hone check lists for that file.

The `"ts"` projection kind is for a TypeScript `eslint.config.ts`, which ESLint loads through jiti installed at the repository root. To take it, set the kind in `hone.config.json`, run `hone:project`, which writes one typed `hone.eslint.ts` at each config root and `hone.eslint.checks.ts` at the repository root, change each config's import to `./hone.eslint.js`, and commit:

```json
{ "eslintProjectionKind": "ts" }
```

```ts
import projection from "./hone.eslint.js";
```

Commit the projection, every slice and the configs. Hone's check reads this configuration and fails if the projection or a slice is missing, not in effect, or out of date, so re-run `hone:project` whenever `hone.config.json` changes, a person edits `hone-records`, or Hone is updated. `hone record-debt`, `hone prune-debt` and `hone authorise` write it themselves after they change records. The repository's ESLint must resolve `@hailstails/hone` from the repository root. [README.md](../README.md#adopting-the-eslint-mechanism) has the details.
