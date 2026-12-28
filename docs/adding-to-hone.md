# Adding to Hone

How to add a symptom, a check or an engine to Hone itself. A team adding checks in its own repository follows [extending.md](extending.md) instead.

- A **symptom** is something seen in code. It points at the cases it may indicate ([how to read the rules](../rules/README.md)).
- A **check** is one way of finding a symptom, addressed `<symptom>#<check>`.
- A **piece** is a check's code for one engine.
- An **engine** runs pieces over a repository: `walker`, `eslint`, `oxlint` and `review`. Each has one **runner**. A `review` check is left to a reviewer ([the review projection](review-projection.md)).
- A **native channel** is a way the engine's own tool lets a team exempt or weaken a rule, outside Hone's records.

## Add a symptom

Add two files under `rules/typescript/symptoms/`:

- `<symptom>.md` holds the `# Title` and any prose.
- `<symptom>.json` holds its facts: what was `seen`, what it `mayIndicate`, where the breach usually sits, how it is seen, the recipes that answer it and its correct uses. [authored-class-or-this.json](../rules/typescript/symptoms/authored-class-or-this.json) is an example.

The file's name is the title in lower case with hyphens. Every case, principle, rule and recipe it names must already have its own page, or be added with it. A symptom with no check is held in review.

## Add a check

A new check is five things:

1. **Its page**, `rules/typescript/symptoms/<symptom>/<check>.md`: what it flags, an example and, where one helps, the fix. `<check>.json` beside it holds what the check misses and where its settings come from.
2. **Its examples**, `<check>.examples.json`, with a `flag` and an `allow` list. Each list needs at least one example. A flagged example lists the lines that must be found, and an allowed one lists none. Write these first. Walker and ESLint can keep their own examples beside `piece.json`. For Oxlint or examples shared across engines, use `src/infrastructure/content-files/rule-sets/check-examples/<symptom>/<check>.examples.json`. All three `class-keyword` pieces read the same file there.
3. **Its piece**, `piece.json` in `src/infrastructure/engines/<engine>/<symptom>/<check>/`, with its module beside it when the module belongs to that piece. A shared ESLint and Oxlint plugin module lives in `src/infrastructure/engines/protocol/plugin-rules/`. The `class-keyword` ESLint and Oxlint declarations use `"moduleScope": "shared"` to name `class-authoring.ts` there.
4. **Its tests.** Each source file has a test beside it. Add the check to its engine's list in `src/composition/walker-checks-conformance.integration.test.ts` or, for ESLint and Oxlint, `src/composition/eslint-checks-conformance.integration.test.ts`, which run each shipped check over its examples.
5. **Its selection.** Add it to `checks` in Hone's own `hone.config.json`. Fix what it finds, or hold it with `record-debt`.

Use ESLint or Oxlint for what a lint rule can see, and the walker for files, names and whole-repository facts a lint rule never sees. Reuse a standard rule before writing one.

A check may have a piece on more than one engine. Every piece answers the same examples, which is what holds them to one verdict.

### piece.json

`AuthoredPieceDeclaration` and `AuthoredExample` in `src/domain/rule-set/authored-rule-set-types.ts` list every field. The ones most pieces need:

| Field | What it says |
|---|---|
| `anchor` | Where a finding sits: `{ "kind": "keyword", "keyword": "class" }` for a token, `{ "kind": "file" }` for the file |
| `settings` | What the runner needs to load the piece. Each engine has its own shape |
| `checkSettings` | What a repository may set, each with its `kind` and `default` |
| `conventions` | The declared conventions the piece is handed, such as `layers`. An example may declare only these |
| `editions` | The check's editions. A change that finds more is a new edition, so an adopter's run never turns red by itself |
| `implementation` | Another check whose code this one shares, in place of its own module |

The [walker runner](https://github.com/HailsTails/hone/blob/main/src/infrastructure/engines/walker/runner/README.md#writing-a-piece) and [ESLint runner](https://github.com/HailsTails/hone/blob/main/src/infrastructure/engines/eslint/runner/README.md#writing-a-piece) pages give `settings` and the module's contract. For a worked example, compare the two pieces of `authored-class-or-this#class-keyword`: `src/infrastructure/engines/walker/authored-class-or-this/class-keyword/` and `src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/`.

### What a piece may import

- Its own folder, its engine's `runner/`, `src/domain/`, `src/application/ports/`, `src/infrastructure/content-files/` and `src/infrastructure/kernel/`. Another engine's piece is out of reach.
- A package only as a type, and only one its runner lists in `piece-type-packages.json`. A walker piece is handed TypeScript's API, and an ESLint rule gets what it needs from its context.
- Nothing dynamically.

`delivery/architecture/piece-imports.integration.test.ts` holds this for every piece, so a new one needs no change there.

## Add an engine

1. Add its name to `ENGINE_IDS` in `src/domain/rule-set/identifier-types.ts`. The type check then names each table that needs a row for it.
2. Create `src/infrastructure/engines/<engine>/runner/runner.ts`, exporting `namedChecksRunner`. Build it in a factory in its own file, so its tests can pass doubles. The walker's `runner.ts` is the smallest example.
3. Add `runner/piece-type-packages.json`, the packages a piece may import types from.
4. Import the tool's package in one file only, and add that file to `delivery/architecture/vendor-boundaries.ts`. Take files, modules and paths through Hone's own ports.
5. Declare a tool the adopting repository supplies as a peer dependency, with its floor at the oldest release the runner is tested on, and bind the runner to it with `toolchainBoundNamedChecksRunner`. A missing or out-of-range tool is then `toolchain-unavailable`, before any piece loads.
6. Add a conformance test beside the other engines', and a piece for at least one check.

### What a runner returns

`namedChecksRunnerModuleSchema` in `src/infrastructure/engines/protocol/checks/checks-runner-module-schema.ts` parses the runner, and Hone parses everything a call returns. A value outside its schema fails the run.

| Member | What it is |
|---|---|
| `fileScope` | `tracked` for every tracked file, `typescript` for TypeScript files only, `none` for a runner that reads no file |
| `projectedKinds` | The native exception kinds a record can cover |
| `run` | The findings, the native exceptions, the state of the projection, and `measured`: one `{ check, file }` pair for each check it measured on each file |
| `conform` | A verdict for each check and example, without reading the repository |
| `project` | The files to write for the team's own run of the tool to load, and any to remove. An engine that projects nothing returns none |

A runner never decides whether a record holds. Hone hands it every record for the engine, and judges forfeiture itself from what `run` reports.

## Engines inside a team's own tool

ESLint and Oxlint also run in the team's editor and scripts. Such an engine does two more things: it projects the records, so the team's own run honours them, and it reports every native channel that touches a selected check. List every channel the tool has, and map each to a kind in `nativeExceptionKindSchema`. An exception no record covers fails the run, whether or not it hides a finding.

### ESLint's native channels

A checked file is a tracked `.ts`, `.tsx`, `.mts` or `.cts` file. A selected rule is the ESLint rule of a selected check.

| ESLint native channel | Exception kind | Can a record cover it? |
|---|---|---|
| A checked file the team's configuration ignores, reported for every selected check | `ignore` | No |
| A selected rule the team's configuration leaves below `"error"` on a checked file | `config-override` | Yes, by a record on its check and file |
| An entry for a selected rule in a tracked `eslint-suppressions.json`, or in a file a script names with `--suppressions-location` | `suppression-entry` | No |
| An `eslint-disable`, `eslint-disable-line` or `eslint-disable-next-line` comment that names a selected rule, or names none and so escapes them all | `inline-disable` | Yes, by a record on its check and file |
| An `/* eslint ... */` comment that configures a selected rule, or cannot be parsed | `inline-rule-config` | No |
| An option in a tracked `package.json` script that weakens a selected rule: `--rule`, `--suppress-rule`, `--suppress-all`, `--no-config-lookup`, `--parser`, `--parser-options` or `--plugin`; or `-c`, `--config` or `--ignore-pattern`, unless the script's own folder settles that it changes nothing | `command-line-option` | No |

An option passed outside a `package.json` script, such as in a CI step or an editor setting, is not found. It cannot change Hone's own findings, which come from a run with the team's configuration, ignores, suppressions and comments all off.

### The ESLint projection

`hone project` writes `hone.eslint.mjs` at the repository root, and a slice beside each package configuration the team's ESLint loads. It turns every selected rule on at `"error"`, then off for the files that records hold. The team spreads it last in its own configuration.

Each check compares the file with what would be written now, then asks the team's configuration for its effect: every selected rule must be on somewhere, and off wherever a record holds it. A stale file is `out-of-date` or `missing`. A current file the configuration does not load is `not-included`.
