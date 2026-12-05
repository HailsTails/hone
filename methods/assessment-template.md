# Assessment

What this repository's checks are telling us, and where the code is going. Each check's section sharpens what the symptoms page says for this codebase; it does not repeat the rule. Read a check's section before changing code to make it pass.

Name each check by its address in `hone.config.json`: `<symptom>#<check>`, or `<rule set>/<symptom>#<check>` for a team rule set's.

## Rules adopted

- `<rule>`: <why it matters in this codebase, in one line>

## Checks not adopted

The rule the check's symptom indicates does not apply to this codebase.

- `<check address>`: <why it does not apply>

## Checks adopted, engine not run

The rule binds, but its check is not a true measure of the intent here, or cannot work here. Review carries the intent.

- `<check address>`: <why the check does not fit here>; <how review covers the intent>

## Judgement rules adopted

Applied in review with the lens each rule item names.

- `<rule>`: <lens>

## <check address>

- **Cause here:** <a case or breach site from the symptom's "May indicate" or "Breach usually sits", named as the symptoms page names it>. <How it shows in this codebase.>
- **Sites:** <count> at <commit>, in <folders or files>. For example <file:line>, <file:line>.
- **Forward goal:** <the cleaner design, in this codebase's terms>.
- **Steps:** 1. <the step that unlocks the rest> 2. <the next step>
- **Debt:** held by <owner>; recorded in `hone-records/debt/<symptom>.json` (`hone-records/<rule set>/debt/<symptom>.json` for a team rule set's), or none.

Repeat **Cause here** and **Sites** for each cause the sites show. Write one section per check whose findings are not all fixed in the change that adopts it, with its check address alone as the heading.
