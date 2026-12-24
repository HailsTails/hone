# Moving off `waivedClauses`

Earlier releases let a repository record a `clause-wide-carve-out` and set `"assessment": { "waivedClauses": "not-run" }` in `disciplines.json`, or pass `--waived-clauses not-run`, so the carved-out clause was not run. That setting and that flag are gone. A clause now states this itself, in `clauses`. With either one still in place, `disciplines.json` is `file-malformed`, naming `waivedClauses` and the clause states to use, or the flag is `arguments-invalid`.

For each clause the setting skipped:

1. **Say what is true of it.** Set the clause to `"not-run"` when the rule binds but its check is not a true measure of the rule here, or cannot work here, such as the ESLint-only `CD-6#naming-convention` (`name-off-its-casing#naming-convention`) with no ESLint installed: the report lists it under `notRun`, and the rule is owed through review. Set it to `"not-adopted"` when the rule does not apply to this codebase. If neither is true, and the clause is debt the codebase cannot pay right now, keep its mechanism and its carve-out, and let the check run; see [ADOPTING.md](../ADOPTING.md#4-write-honeconfigjson) step 4.
2. **Delete its carve-out** from `discipline-exceptions.json` when the clause is now `"not-run"` or `"not-adopted"`: an entry on such a clause is invalid, as `clause-not-run` or `clause-not-adopted`, and fails the run.
3. **Remove the setting and the flag.** Delete `waivedClauses` from `assessment` in `disciplines.json`, and `--waived-clauses` from scripts, CI and the pre-push hook.
4. **Re-project** if any clause was `eslint`: run `npm run --silent hone:project`. The projection no longer carries the clause's rule or its `"off"` block; commit it.
5. **Run the check.** The `assessment` section's `waived-clauses` line is gone, and the verdict line is no longer marked `(partial assessment)` unless forfeiture is assessed elsewhere.
