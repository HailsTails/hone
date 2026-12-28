# Walker runner

The walker runner is Hone's own engine for checks that read a project's TypeScript source directly. Core hands it the selected checks and the files to check; it loads each check's piece module, parses each file once, visits every node of the syntax tree, and reports a hit wherever a piece's check finds one. It has no suppression format of its own. The one native channel it reports is a TypeScript directive, `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck`, in a file the check's piece reads, for each check whose `piece.json` settings list that directive in `escapingDirectives`; each is an `inline-disable` of that check, which only a file record on that check and file covers.

## Runtime

- From source, a Node version that `engines.node` in `package.json` allows, which runs the `.ts` modules directly by stripping types. The built package is plain JavaScript.
- `zod`, for the piece settings and for every value a loaded check returns.
- `typescript`, for parsing. Only `typescript-parse.ts` imports it.

## Files

- `walker-piece.ts` declares the contract a piece implements, `WalkerPiece`, in one of two forms. A per-file piece exports `createPerFileCheck`, which receives the piece's selected checks, the test files, the conventions its `piece.json` lists and TypeScript's API, and returns a prepared check with only `createFileCheck`, which never answers `typed`. A whole-run piece exports `createPreparedCheck`, which also receives the repository's tracked paths with a `disk` for reading files around them, such as a base config under `node_modules`, and the unchecked files, and returns a prepared check with per-file `createFileCheck` and a repository-wide `readHits`. A check that exports both, a per-file check that returns `readHits`, and a per-file piece whose settings say `"types": "read"` are refused. A piece reads a check's settings with `readCheckSetting({ binding, name, kind })` from `@hailstails/hone/walker`, which returns the typed value of a setting the check declares with that kind, and a `setting-undeclared` failure for any other. A module whose `check` still exports `createCheck`, the entry from before settings were typed, fails to load as `pieces-on-old-entry`.
- `walker-disk.ts` builds the `disk` a piece is handed: for a run, the real files under the repository root, untracked ones included, read through the file ports; for a conformance case, the case's texts in memory.
- `source-scope.ts` classifies a repository path as `generated` (under `node_modules`, `dist`, `build`, `coverage`, `.git`, or a root `vendor`) or `authored`, so every piece skips generated folders the same way.
- `walker-check-schema.ts` holds the schema for a check's settings: `module`, a path inside the piece folder ending `.ts`, and optionally `escapingDirectives`, the TypeScript directives that escape the check, or `"types": "read"`, which says the piece reads types.
- `type-directives.ts` reads a comment as a TypeScript directive only where the compiler honours it, and turns each directive a check lists into an `inline-disable` of that check. A piece that judges directives reads them through it too.
- `pieces/check-setting.ts` reads a check setting of the kind a piece expects (`value`, `text-list`, `pattern-list` or `located-pattern-list`) from the typed values core settles for each binding, and reports a setting of another kind, or none, as `setting-undeclared`, a list read from a setting declared without a kind as `setting-kind-undeclared`, and a kind outside those as `setting-kind-unknown`. A piece's `piece.json` states each setting's `kind`; a piece that reuses an implementation takes the kind the implementation declares.
- `prepare-walker-pieces.ts` loads each selected module once, reads which form its `check` takes, and prepares it with every selected check that names it.
- `observe-walker-file.ts` offers one file to every prepared piece, parses it once if any piece asks for syntax, walks it, and collects the hits.
- `observe-typed-files.ts` offers each checked file to every piece that reads types, then builds one TypeScript program for each `tsconfig.json` that covers such a file, hands the pieces its files, and lets it go before building the next. Programs whose configs parse files alike are built one after another, and each takes over the parsed files it shares with the one before (`shared-sources.ts`). No program is built when no selected piece reads types.
- `type-coverage.ts` finds the `tsconfig.json` or `jsconfig.json` that covers each file, through the same reader as Oxlint's typed checks, and builds its program. A referenced project is read from its source, so nothing has to be built first.
- `create-walker-runner.ts` builds the runner from its ports: file text, module loading, paths and parsing.
- `typescript-parse.ts` binds the parse port to TypeScript. It parses with parent pointers set, so a piece can walk a node's ancestors through `node.parent`.
- Hone's own pieces parse JSON with comments, such as `tsconfig.json`, through `src/infrastructure/kernel/jsonc-parse.ts`, which is not one of the package's public entries. A team's piece reads such a file with TypeScript's own parser on the syntax API `createPreparedCheck` hands it, `syntaxApi.parseConfigFileTextToJson(file, text)`, which returns the parsed value as `config` and sets `error` when it cannot parse the text.
- `runner.ts` is the runner core loads, wired to the default ports.
- `piece-type-packages.json` lists the packages a piece may import types from. It is not the runtime list above.

## Writing a piece

A walker piece lives at `infrastructure/engines/walker/<symptom>/<check>/`, beside its `piece.json`, whose check settings name the module, for example `{ "module": "class-syntax.ts" }`. The module exports `check`, typed `WalkerPiece` from `walker-piece.ts`. A check whose answer for a file comes only from that file takes the per-file form; one that reads other files, the file list or types takes the whole-run form. Nothing stops a module reading files through its own imports or through `syntaxApi.sys`, so a piece that does must take the whole-run form. A whole-run piece is handed `uncheckedFiles`, the tracked files the run does not check (excluded, or in a folder with its own `hone.config.json`), since an import or a reference may still name one; a per-file piece is not. A piece is handed only the conventions its `piece.json` lists: `"conventions": ["layers"]` hands it the declared `layers`; `"generated"` hands it the declared `generated` entries. A piece never imports `typescript` at runtime: it calls the `syntaxApi` it is handed, so the nodes it inspects and the functions it calls come from one TypeScript instance.

The runner offers the piece every tracked path in the repository, and the piece decides per file, without reading it, what to do:

- `skipped`: the file is outside the piece's scope. Every piece filters its own files, for example to `.ts` and `.tsx` sources, test files, or `tsconfig.json`.
- `complete` with hits: the piece decided from the path, or from `readText()`, alone.
- `syntax` with `createObservers`: the runner parses the file once for all pieces and calls `createObservers` with the tree and `createAnchor`, which turns a source position into a 1-based line and 0-based column. The returned observers receive `readNode` and `readNodeEnd` for every node, `readComment` for every comment, and `readHits` returns the file's hits.
- `code-lines` with `mapCodeLinesToHits`: the runner parses the file and calls `mapCodeLinesToHits` with `codeLines`, each line as written beside its code, where string and template text, regular expression bodies and comments are blanked. The lines are built once per file for all such pieces.
- `typed` with `mapTypesToHits`: only for a piece whose `piece.json` settings say `"types": "read"`, which answers nothing but `typed` or `skipped`. The runner calls `mapTypesToHits` with the TypeScript `program`, the file's tree in it as `sourceFile`, and `createAnchor`. A file no `tsconfig.json` covers is reported as `types-not-read`, and `--typed-checks elsewhere` leaves the piece to another run.

After every file, a whole-run prepared check's `readHits` may return repository-wide hits, each naming its file. Every hit names one of the piece's selected checks and carries a snippet the piece chooses.

`conform` runs each case as a repository holding the case's file and any files the case brings `alongside`, all on its `disk` under the root `/repository`. Only lines flagged in the case's own file count.

A piece that throws, or returns a value outside its schema, makes the run fail as `piece-invalid`. A piece that cannot parse a file returns a failed result whose error is `{ kind: "file-unparseable", file, detail }`, and the check stops with `load failure: engine-failed walker file-unparseable <file> <detail>`.
